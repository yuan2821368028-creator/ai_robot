/**
 * 能力核心(唯一真源)。API / MCP / CLI / 定时 四面都调 core[capability],逻辑只写一遍。
 * 每个 key = manifest.capabilities[].id(全平台铁律:capability.id ↔ core 方法名 ↔ schedule/mcp/cli 引用)。
 * 鉴权/审计/数据范围由平台宿主统一兜底;core 内只做行级隔离(tenantOf)与业务编排。
 * 多数能力直接转发到 registry 的 CRUD;generateReport/runDailySummaries 编排解密→LLM→Webhook。
 */
import type { AuthContext } from "@platform/sdk";
import * as registry from "./registry.js";
import * as settings from "./settings.js";
import { generateDaily } from "../summary/daily.js";
import { sendText } from "../channels/webhook.js";
import { WECOM_DATA_DIR } from "../config.js";

export type { AuthContext };

/** CST(UTC+8)下相对今天 offsetDays 天的 YYYY-MM-DD。0=今天,-1=昨天。 */
function cstDay(offsetDays = 0): string {
  const d = new Date(Date.now() + 8 * 3600 * 1000 + offsetDays * 86400 * 1000);
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export const core = {
  // --- 群注册表 ---
  listGroups: registry.listGroups,
  upsertGroup: registry.upsertGroup,
  deleteGroup: registry.deleteGroup,

  // --- MCP server 与授权 ---
  listMcp: registry.listMcp,
  upsertMcp: registry.upsertMcp,
  deleteMcp: registry.deleteMcp,
  setGroupMcp: registry.setGroupMcp,
  getGroupMcp: registry.getGroupMcp,

  // --- 智能机器人(多实例,长连接;GET 掩码 secret / PUT 掩码占位不覆盖) ---
  async listAibots(ctx: AuthContext, input: { keyword?: string } = {}) {
    const list = await registry.listAibots(ctx, input);
    return list.map((a) => ({ ...a, secret: a.secret ? settings.SECRET_MASK : "" }));
  },
  upsertAibot: registry.upsertAibot,
  deleteAibot: registry.deleteAibot,

  // --- 定时任务 ---
  listTasks: registry.listTasks,
  upsertTask: registry.upsertTask,
  deleteTask: registry.deleteTask,

  // --- 群内反馈 ---
  submitFeedback: registry.submitFeedback,
  listFeedback: registry.listFeedback,
  getFeedbackImage: registry.getFeedbackImage,

  // --- 模块运行设置(GET 掩码 / PUT 掩码占位不覆盖) ---
  getSettings: settings.getSettingsForDisplay,
  updateSettings: settings.updateSettings,

  /**
   * [write] 为指定群即时生成某日日报(解密读消息 → LLM 汇总 → 可选 Webhook 回写)。
   */
  async generateReport(
    ctx: AuthContext,
    input: { groupId: string; day?: string; send?: boolean },
  ): Promise<{ groupId: string; day: string; report: string | null }> {
    const day = input.day ?? cstDay(0);
    const group = await registry.getGroup(ctx, { id: input.groupId });
    if (!group) return { groupId: input.groupId, day, report: null };
    const s = await settings.loadSettings(ctx.tenantId ?? "default");
    const dataDir = s.wecom_data_dir || WECOM_DATA_DIR;
    if (!dataDir) throw new Error("数据目录未配置(设置→企微解密),无法解密生成日报");
    const keyHex = s.wecom_key || registry.currentKey();
    const report = await generateDaily(dataDir, keyHex, group, day);
    if (report && input.send && group.webhook) await sendText(group.webhook, report);
    await registry.logRun(ctx, { groupId: input.groupId, kind: "report", detail: { day, sent: !!(report && input.send) } });
    return { groupId: input.groupId, day, report };
  },

  /**
   * [write] 定时驱动入口(被 manifest.schedules 以 service 身份每日调用):
   * 扫描启用且有 Webhook 的群,逐群生成昨日日报并回写。无数据/无 key 时优雅跳过(不抛,避免拖垮平台 cron)。
   */
  async runDailySummaries(
    ctx: AuthContext,
    _input: unknown,
  ): Promise<{ generated: number }> {
    const s = await settings.loadSettings(ctx.tenantId ?? "default");
    const dataDir = s.wecom_data_dir || WECOM_DATA_DIR;
    let key = s.wecom_key;
    if (!key) {
      try {
        key = registry.currentKey();
      } catch {
        key = "";
      }
    }
    if (!dataDir || !key) {
      console.warn("[wecom-bot] 数据目录/解密 key 未就绪,跳过日报");
      return { generated: 0 };
    }
    const groups = (await registry.listGroups(ctx, {})).filter((g) => g.enabled && g.webhook);
    const day = cstDay(-1); // 昨天
    let generated = 0;
    for (const group of groups) {
      try {
        const report = await generateDaily(dataDir, key, group, day);
        if (report) {
          await sendText(group.webhook!, report);
          generated += 1;
          await registry.logRun(ctx, { groupId: group.id, kind: "summary", detail: { day } });
        }
      } catch (e) {
        console.error(`[wecom-bot] 日报生成失败 ${group.id}:`, (e as Error).message);
      }
    }
    return { generated };
  },
};

export type Core = typeof core;
