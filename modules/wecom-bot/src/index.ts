/**
 * 模块入口 + 运行时装配。
 *  1) 静态契约导出:manifest 与四面(api/mcp/cli/events)。
 *  2) startRuntime():把入站轮询与任务调度接起来——
 *     Poller(message.db) → 门控(replyMode) → runAgent(loop+MCP, 每群授权工具) → sendText(webhook);
 *     Scheduler(wb_task) → daily_summary/mcp_query/broadcast。
 *     防御性:无 WECOM_DATA_DIR/key 时入站轮询空转,bff 仍正常(API/定时面不依赖它)。
 */
import type { AuthContext } from "@platform/sdk";
import type { FeedbackImageItem, FeedbackType, Group, UnifiedMessage } from "./types.js";
import { config } from "./config.js";
import * as registry from "./core/registry.js";
import { McpManager } from "./agent/mcp.js";
import { Poller } from "./channels/poller.js";
import { Scheduler } from "./tasks/scheduler.js";
import { runAgent } from "./agent/loop.js";
import { sendText } from "./channels/webhook.js";
import { AiBotClient } from "./channels/aibot.js";
import { loadSettings } from "./core/settings.js";
import { readFile } from "node:fs/promises";
import { decodeSilkToWav16k } from "./decrypt/voice.js";
import { transcribe } from "./agent/volc-asr.js";

export { manifest } from "../module.manifest.js";
export { default } from "../module.manifest.js";
export { core } from "./core/index.js";
export { apiRoutes } from "./api/index.js";
export { mcpTools } from "./mcp/index.js";
export { cliCommands } from "./cli/index.js";
export { eventHandlers } from "./events/index.js";

/** 后台运行时以 service 身份访问 registry(绕 Casbin,租户 default)。 */
const SERVICE_CTX: AuthContext = {
  subjectId: "system:wecom-bot",
  subjectType: "service",
  roles: ["tenant-admin"],
  tenantId: "default",
  dataScope: "all",
};

let poller: Poller | undefined;
let scheduler: Scheduler | undefined;
let mcp: McpManager | undefined;
const aibots: AiBotClient[] = [];

/**
 * 入站门控:返回要交给 Agent 的 query 文本;null=不回复。
 * 解密全量读路径拿不到结构化 @ 信息,故 command_only/mention_only 在此都以唤醒前缀触发;silent 从不回复。
 * (真·@ 触发属官方智能机器人路径,本项目暂未接入。)
 */
function replyGate(group: Group, text: string, wakePrefix = "/"): string | null {
  if (group.replyMode === "silent") return null;
  const t = text.trim();
  if (t.startsWith(wakePrefix)) return t.slice(wakePrefix.length).trim() || null;
  return null;
}

const FEEDBACK_RECORDED_REPLY = "已记录你的反馈，我们会尽快处理。感谢！";
const RECENT_IMAGE_CONTEXT_MS = 10 * 60 * 1000;
const MAX_RECENT_IMAGE_CONTEXT = 3;

type ImageFeedbackContext = {
  text: string;
  imageUrl?: string | null;
  imageSummary?: string | null;
  imagePreviewDataUrl?: string | null;
  images?: FeedbackImageItem[];
  ts: number;
};

function detectFeedback(text: string, hasImage = false): { type: FeedbackType; summary: string } | null {
  const t = text.trim();
  const lower = t.toLowerCase();
  const isSuggestion = /建议|优化|改进|希望(?:能|可以)?|可以加|能不能加|加一个|新增/.test(t);
  const isBug = /\bbug\b|报错|错误|异常|闪退|崩溃|有问题|功能异常|点不动|没反应|卡住|卡死|无法提交|提交不了|打不开|打开失败|搜索不出|显示异常|加载失败|白屏|失效/.test(lower);
  const asksRecord = /记录|记一下|反馈|帮我记|提个|提一个|我提|提交/.test(t);
  const recordBug = asksRecord && /bug|问题|故障|报错|错误|异常/.test(lower);
  const screenshotRecord = hasImage && asksRecord;
  if (t.length < 4 && !screenshotRecord) return null;
  if (!isSuggestion && !isBug && !recordBug && !screenshotRecord) return null;
  return {
    type: isSuggestion && !isBug && !recordBug ? "suggestion" : "bug",
    summary: t ? t.slice(0, 160) : hasImage ? "用户提交了带截图的反馈" : "",
  };
}

async function captureFeedback(input: {
  group: Group;
  senderId: string;
  text: string;
  hasImage?: boolean;
  imageUrl?: string | null;
  imageSummary?: string | null;
  imagePreviewDataUrl?: string | null;
  images?: FeedbackImageItem[];
  imageContext?: ImageFeedbackContext[] | null;
}): Promise<boolean> {
  const imageContext = input.hasImage ? [] : (input.imageContext ?? []);
  const effectiveHasImage = !!input.hasImage || imageContext.length > 0;
  const detected = detectFeedback(input.text, effectiveHasImage);
  if (!detected) return false;

  const currentText = input.text.trim();
  const rawContent = imageContext.length
    ? [
        ...imageContext.map((ctx, idx) => {
          const contextText = ctx.text.trim();
          return contextText
            ? `关联图片消息 ${idx + 1}：${contextText}`
            : `关联图片消息 ${idx + 1}：[图片]`;
        }),
        currentText ? `当前反馈：${currentText}` : "",
      ]
        .filter(Boolean)
        .join("\n")
    : currentText || detected.summary;

  const contextImages = imageContext.flatMap((ctx) => ctx.images?.length
    ? ctx.images
    : [{ url: ctx.imageUrl ?? null, summary: ctx.imageSummary ?? null, previewDataUrl: ctx.imagePreviewDataUrl ?? null }]);
  const effectiveImages = input.images?.length ? input.images : contextImages;
  const contextImageSummary = imageContext
    .map((ctx, idx) => (ctx.imageSummary?.trim() ? `图片消息 ${idx + 1}：${ctx.imageSummary.trim()}` : ""))
    .filter(Boolean)
    .join("\n\n");
  const firstContextImage = effectiveImages.find((ctx) => ctx.url || ctx.previewDataUrl || ctx.summary);

  await registry.submitFeedback(SERVICE_CTX, {
    groupId: input.group.id,
    groupName: input.group.name,
    reporterId: input.senderId || "unknown",
    type: detected.type,
    rawContent,
    summary: detected.summary,
    hasImage: effectiveHasImage,
    imageUrl: input.imageUrl ?? firstContextImage?.url ?? null,
    imageSummary: input.imageSummary ?? (contextImageSummary || null),
    imagePreviewDataUrl: input.imagePreviewDataUrl ?? firstContextImage?.previewDataUrl ?? null,
    images: effectiveImages,
  });
  return true;
}

/** 启动模块常驻运行时(由平台 module-runtime 宿主在 bff 启动后调用一次)。 */
export async function startRuntime(): Promise<void> {
  const settings = await loadSettings(SERVICE_CTX.tenantId);
  const dataDir = settings.wecom_data_dir || config.WECOM_DATA_DIR;
  const wakePrefix = settings.wake_prefix || "/";
  const botName = (settings.bot_name || "").trim(); // 名字唤醒:群内非@消息含此名也触发
  const ignoreSenders = settings.ignore_senders
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  const groups = (await registry.listGroups(SERVICE_CTX, {})).filter((g) => g.enabled);
  const byId = new Map(groups.map((g) => [g.id, g]));
  // 智能机器人 chatid → 群(多群时 aibot 路径按 chatid 匹配;解密路径仍按 id=conversation_id)。
  const byChatid = new Map(groups.filter((g) => g.chatid).map((g) => [g.chatid!, g]));

  // 连接所有启用的 MCP server(连不上不阻断)。
  mcp = new McpManager();
  try {
    const servers = (await registry.listMcp(SERVICE_CTX, {})).filter((s) => s.enabled);
    if (servers.length) await mcp.connect(servers);
  } catch (e) {
    console.error("[wecom-bot] MCP 连接失败:", (e as Error).message);
  }

  // 预载每群授权的 MCP server 白名单(per-group authz)。
  const groupMcp = new Map<string, string[]>();
  for (const g of groups) {
    try {
      groupMcp.set(g.id, await registry.getGroupMcp(SERVICE_CTX, { groupId: g.id }));
    } catch {
      groupMcp.set(g.id, []);
    }
  }

  // ── 追问接话(非@接话)状态 ───────────────────────────────
  // 每群记最近几条 @(open_userid + 文本核 + 时间)与最近回复时间。解密轮询里把"回复后窗口内、
  // 同一人、非@"的消息当追问:按该人(open_userid)权限查 ERP 并主动推回。认不出身份则不答(fail-closed)。
  type AtRec = { openId: string; norm: string; ts: number };
  const followup = new Map<string, { ats: AtRec[]; lastReplyTs: number; aterNumeric: string }>();
  const numericToOpen = new Map<string, string>(); // 解密数字id → open_userid(从@关联学到)
  const recentImageContext = new Map<string, ImageFeedbackContext[]>();
  const imageContextKey = (groupId: string, senderId: string) => `${groupId}:${senderId || "unknown"}`;
  const getRecentImageContext = (groupId: string, senderId: string): ImageFeedbackContext[] => {
    const key = imageContextKey(groupId, senderId);
    const list = recentImageContext.get(key) ?? [];
    const fresh = list.filter((rec) => Date.now() - rec.ts <= RECENT_IMAGE_CONTEXT_MS);
    if (fresh.length !== list.length) {
      if (fresh.length) recentImageContext.set(key, fresh);
      else recentImageContext.delete(key);
    }
    return fresh;
  };
  const noteImageContext = (
    groupId: string,
    senderId: string,
    input: Pick<ImageFeedbackContext, "text" | "imageUrl" | "imageSummary" | "imagePreviewDataUrl" | "images">,
  ) => {
    const key = imageContextKey(groupId, senderId);
    const list = [...getRecentImageContext(groupId, senderId), { ...input, ts: Date.now() }];
    recentImageContext.set(key, list.slice(-MAX_RECENT_IMAGE_CONTEXT));
  };
  const clearImageContext = (groupId: string, senderId: string) => {
    recentImageContext.delete(imageContextKey(groupId, senderId));
  };
  const fuState = (id: string) => {
    let s = followup.get(id);
    if (!s) {
      s = { ats: [], lastReplyTs: 0, aterNumeric: "" };
      followup.set(id, s);
    }
    return s;
  };
  const norm = (t: string) => t.replace(/[^一-鿿0-9a-zA-Z]/g, "").toLowerCase();
  const noteAt = (groupId: string, openUserId: string, text: string) => {
    const s = fuState(groupId);
    s.ats.push({ openId: openUserId, norm: norm(text), ts: Math.floor(Date.now() / 1000) });
    if (s.ats.length > 6) s.ats.shift();
  };
  const noteReply = (groupId: string) => {
    fuState(groupId).lastReplyTs = Math.floor(Date.now() / 1000);
  };

  // 主动推到群:优先智能机器人 aibot_send_msg(按 chatid,一个机器人定向、物理上不串群);
  // 无 chatid 或长连接不可用时回落该群自己的 webhook;都没有则记日志。
  const pushToGroup = async (group: Group, text: string): Promise<void> => {
    const bot = aibots.find((b) => b.ready) ?? aibots[0];
    if (group.chatid && bot) {
      try {
        await bot.sendToChat(group.chatid, text);
        console.log(`[wecom-bot] aibot 主动推 群=${group.id} chatid=${group.chatid} ${text.length}字`);
        return;
      } catch (e) {
        console.error(
          `[wecom-bot] aibot 主动推失败 群=${group.id}: ${(e as Error).message}` +
            `(可能超 24h 会话窗,需群里先 @ 一次机器人)`,
        );
      }
    }
    if (group.webhook) {
      await sendText(group.webhook, text);
      return;
    }
    console.warn(`[wecom-bot] 主动推无通道 群=${group.id}: 无 chatid/aibot 也无 webhook`);
  };

  // 追问判定:命中 @ 关联或追问则返回 true(轮询不再走唤醒前缀)。
  const tryFollowup = async (group: Group, msg: UnifiedMessage): Promise<boolean> => {
    const s = followup.get(group.id);
    const tsSec = Math.floor(msg.ts / 1000);
    const nrm = norm(msg.text);
    // 关联 @ 者身份(需已有@记录):解密里的@消息(文本核一致 + 时间相近)→ 学 数字id↔open_userid
    if (s) {
      const hit = s.ats.find(
        (a) =>
          Math.abs(tsSec - a.ts) <= 90 &&
          nrm.length >= 4 &&
          (a.norm === nrm || a.norm.includes(nrm) || nrm.includes(a.norm)),
      );
      if (hit) {
        numericToOpen.set(msg.senderId, hit.openId);
        s.aterNumeric = msg.senderId;
        return true; // 这条是 @ 本身,aibot 已实时回过
      }
    }
    if (!group.followupEnabled) return false;
    // 名字唤醒:非@消息含机器人名 → 按"说话人本人"权限回(不受窗口限制)。认不出说话人则消费不答。
    if (botName && msg.text.includes(botName)) {
      // 手机号认人优先(ERP OBO 吃手机号,免@);退回@时学到的密文 open_userid。
      const ident = msg.mobile && /^1\d{10}$/.test(msg.mobile) ? msg.mobile : numericToOpen.get(msg.senderId);
      if (!ident) return true; // 认不出谁(无手机号、也没@过)→ 不带越权数据,静默
      const q = msg.text.split(botName).join(" ").replace(/\s+/g, " ").trim() || msg.text;
      const t0 = Date.now();
      const lagSec = Math.floor(t0 / 1000) - tsSec; // 消息发出 → 被我们读到(企微写WAL + 轮询)
      try {
        const reply = await runAgent(group, q, mcp!, groupMcp.get(group.id) ?? [], ident);
        const tA = Date.now();
        if (reply.trim()) {
          await pushToGroup(group, reply.trim());
          const tP = Date.now();
          fuState(group.id).lastReplyTs = Math.floor(Date.now() / 1000);
          await registry.logRun(SERVICE_CTX, { groupId: group.id, kind: "name_wake", detail: { q } });
          console.log(
            `[wecom-bot] 名字唤醒 群=${group.id} 落库滞后=${lagSec}s Agent=${tA - t0}ms 推送=${tP - tA}ms ${reply.trim().length}字`,
          );
        }
      } catch (e) {
        console.error(`[wecom-bot] 名字唤醒失败 ${group.id}:`, (e as Error).message);
      }
      return true;
    }
    // 追问:回复之后 + 窗口内 + 同一@者 + 认得出身份
    const windowSec = (group.followupWindowMin ?? 2) * 60;
    if (
      s &&
      s.lastReplyTs &&
      s.aterNumeric === msg.senderId &&
      tsSec > s.lastReplyTs &&
      tsSec - s.lastReplyTs <= windowSec
    ) {
      const ident = msg.mobile && /^1\d{10}$/.test(msg.mobile) ? msg.mobile : numericToOpen.get(msg.senderId);
      if (!ident) return false; // fail-closed:认不出谁,不带越权数据
      try {
        const reply = await runAgent(group, msg.text, mcp!, groupMcp.get(group.id) ?? [], ident);
        if (reply.trim()) {
          await pushToGroup(group, reply.trim());
          s.lastReplyTs = Math.floor(Date.now() / 1000);
          await registry.logRun(SERVICE_CTX, { groupId: group.id, kind: "followup_reply", detail: { q: msg.text } });
          console.log(`[wecom-bot] 追问接话 群=${group.id} sender=${msg.senderId} ${reply.trim().length}字`);
        }
      } catch (e) {
        console.error(`[wecom-bot] 追问处理失败 ${group.id}:`, (e as Error).message);
      }
      return true;
    }
    return false;
  };

  // 语音消息:解码本机 SILK 缓存 → 火山引擎 ASR → 文字。失败返回空串(上层跳过)。
  const transcribeVoice = async (silkPath: string): Promise<string> => {
    try {
      const wav = await decodeSilkToWav16k(await readFile(silkPath));
      const r = await transcribe(settings, wav);
      if (!r.ok) {
        console.error(`[wecom-bot] 语音转写失败: ${r.errmsg}`);
        return "";
      }
      return r.text.trim();
    } catch (e) {
      console.error(`[wecom-bot] 语音解码失败 ${silkPath}: ${(e as Error).message}`);
      return "";
    }
  };

  // 入站轮询:仅当数据目录 + key 就绪才起(防御:无数据则空转,不崩)。
  let keyHex = "";
  try {
    if (dataDir) keyHex = settings.wecom_key || registry.currentKey();
  } catch {
    keyHex = settings.wecom_key || "";
  }
  if (dataDir && keyHex) {
    poller = new Poller({
      dataDir,
      keyHex,
      intervalMs: 2000,
      allow: groups.map((g) => g.id),
      ignoreSenders,
      onMessage: async (msg) => {
        const group = byId.get(msg.groupId);
        if (!group) return;
        // 语音消息:先转写成文本,再走与文本完全相同的逻辑(名字唤醒/@/追问/唤醒前缀)。
        if (msg.voiceSilkPath) {
          if (!settings.voice_enabled) return;
          const text = await transcribeVoice(msg.voiceSilkPath);
          if (!text) return;
          msg.text = text;
          console.log(`[wecom-bot] 语音转写 群=${msg.groupId} sender=${msg.senderId} → "${text.slice(0, 50)}"`);
        }
        if (!msg.text.trim()) return; // 空消息(未缓存语音 / 空文本)不触发任何逻辑
        if (await tryFollowup(group, msg)) return;
        const query = replyGate(group, msg.text, wakePrefix);
        if (!query) return;
        try {
          const reply = await runAgent(group, query, mcp!, groupMcp.get(group.id) ?? [], msg.senderId);
          if (group.webhook && reply.trim()) await sendText(group.webhook, reply.trim());
          await registry.logRun(SERVICE_CTX, { groupId: group.id, kind: "reply", detail: { q: query } });
        } catch (e) {
          console.error(`[wecom-bot] 处理消息失败 ${group.id}:`, (e as Error).message);
        }
      },
    });
    poller.start();
    console.log(`[wecom-bot] 入站轮询已启动:${groups.length} 群 @ ${dataDir}`);
  } else {
    console.log("[wecom-bot] WECOM_DATA_DIR/key 未就绪,入站轮询空转(API/定时面正常)");
  }

  // 任务调度(wb_task):daily_summary / mcp_query / broadcast。
  scheduler = new Scheduler({
    dataDir,
    currentKey: () => settings.wecom_key || registry.currentKey(),
    getGroup: (id) => byId.get(id),
    listGroups: () => groups,
    push: pushToGroup,
    mcp: mcp!,
  });
  try {
    const tasks = (await registry.listTasks(SERVICE_CTX, {})).filter((t) => t.enabled);
    scheduler.reload(tasks);
    scheduler.start();
    console.log(`[wecom-bot] 任务调度已启动:${tasks.length} 个任务`);
  } catch (e) {
    console.error("[wecom-bot] 调度初始化失败:", (e as Error).message);
  }

  // 官方智能机器人长连接(收@ + 流式回复),可配多个,各跑独立长连接。
  // 与 webhook(发)、解密(读全量)三路互补;无启用项则不连(不影响其他两路)。
  try {
    const bots = (await registry.listAibots(SERVICE_CTX, {})).filter(
      (b) => b.enabled && b.botId && b.secret,
    );
    for (const b of bots) {
      const client = new AiBotClient({
        botId: b.botId!,
        secret: b.secret!,
        wsUrl: b.wsUrl || undefined,
        onMessage: async ({ groupId, senderId, text, hasImage, imageUrl, imageSummary, imagePreviewDataUrl, images }) => {
          console.log(`[wecom-bot] aibot 收到@ chatid=${groupId} senderId=${senderId} text="${text.slice(0, 40)}"`);
          // 智能机器人的 chatid 与解密 conversation_id 不是同一标识,按 chatid 匹配不到群时:
          // 全局只有一个启用群 → 用它(单群部署便捷,人设/MCP 授权照常生效);否则兜底默认人设。
          const matched = byChatid.get(groupId) ?? byId.get(groupId);
          if (!matched) {
            console.log(
              `[wecom-bot] aibot 未按 chatid 匹配群: chatid=${groupId} senderId=${senderId}` +
                ` → ${groups.length === 1 ? "用唯一群 " + groups[0]!.id : "兜底默认人设"}`,
            );
          }
          const group: Group =
            matched ??
            (groups.length === 1
              ? groups[0]!
              : {
                  id: groupId || senderId,
                  tenantId: SERVICE_CTX.tenantId ?? "default",
                  name: null,
                  persona: null,
                  kbCollection: null,
                  webhook: null,
                  replyMode: "command_only",
                  enabled: true,
                });
          if (group.replyMode === "silent") return null;
          noteAt(group.id, senderId, text); // 记 @ 者身份(供解密侧追问关联)
          try {
            const imageContext = hasImage ? [] : getRecentImageContext(group.id, senderId);
            if (await captureFeedback({ group, senderId, text, hasImage, imageUrl, imageSummary, imagePreviewDataUrl, images, imageContext })) {
              clearImageContext(group.id, senderId);
              await registry.logRun(SERVICE_CTX, { groupId: group.id, kind: "aibot_feedback", detail: { hasImage: !!hasImage || imageContext.length > 0 } });
              return FEEDBACK_RECORDED_REPLY;
            }
            if (hasImage) {
              noteImageContext(group.id, senderId, { text, imageUrl, imageSummary, imagePreviewDataUrl, images });
              if (imageSummary?.trim()) return imageSummary.trim();
            }
            const reply = await runAgent(group, text, mcp!, groupMcp.get(group.id) ?? [], senderId);
            console.log(`[wecom-bot] aibot 回复 群=${group.id} ${(reply || "").trim().length}字`);
            noteReply(group.id); // 开追问窗口
            await registry.logRun(SERVICE_CTX, { groupId: group.id, kind: "aibot_reply", detail: { q: text } });
            return reply.trim() || null;
          } catch (e) {
            console.error(`[wecom-bot] 智能机器人处理失败 ${group.id}:`, (e as Error).message);
            return null;
          }
        },
      });
      client.start();
      aibots.push(client);
    }
    console.log(`[wecom-bot] 智能机器人长连接已启动:${bots.length} 个`);
  } catch (e) {
    console.error("[wecom-bot] 智能机器人初始化失败:", (e as Error).message);
  }
}

/** 停止运行时(进程退出时可选调用)。 */
export async function stopRuntime(): Promise<void> {
  poller?.stop();
  scheduler?.stop();
  for (const a of aibots) a.stop();
  aibots.length = 0;
  try {
    await mcp?.close();
  } catch {
    /* ignore */
  }
}
