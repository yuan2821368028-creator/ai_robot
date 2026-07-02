/**
 * 数据访问层(wecom_bot schema 的 CRUD)。API / MCP / CLI / 定时四面经 core/index.ts 都落到这里。
 * 用 @platform/sdk 的 sql(模块只依赖 SDK,不直连 bff 内部——隔离铁律),行级隔离统一用 tenantOf(ctx)。
 * 把 wb_* 行(snake_case)映射成 types.ts 的 Group/McpServer/Task,JSONB 用 sql.json,写操作 run_log 留痕。
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { sql, tenantOf, type AuthContext } from "@platform/sdk";
import { WECOM_KEY_FILE } from "../config.js";
import type {
  AiBot,
  Feedback,
  FeedbackImage,
  FeedbackImageItem,
  FeedbackType,
  Group,
  McpServer,
  ReplyMode,
  McpTransport,
  SubmitFeedbackInput,
  Task,
  TaskType,
} from "../types.js";

/** 机密字段 GET 掩码占位;upsert 收到此占位视为"未改"不覆盖。 */
const SECRET_MASK = "********";

// ---------------- 行 → 契约 映射 ----------------

interface GroupRow {
  id: string;
  tenant_id: string;
  name: string | null;
  persona: string | null;
  kb_collection: string | null;
  webhook: string | null;
  reply_mode: ReplyMode;
  enabled: boolean;
  created_at: string;
  chatid: string | null;
  followup_enabled: boolean;
  followup_window_min: number;
}

interface McpRow {
  id: string;
  tenant_id: string;
  name: string | null;
  transport: McpTransport;
  url: string | null;
  auth: string | null;
  enabled: boolean;
  identity_passthrough: boolean;
}

interface AiBotRow {
  id: string;
  tenant_id: string;
  name: string | null;
  bot_id: string | null;
  secret: string | null;
  ws_url: string;
  enabled: boolean;
}

interface TaskRow {
  id: string;
  tenant_id: string;
  group_id: string | null;
  type: TaskType;
  cron: string | null;
  payload: Record<string, unknown>;
  enabled: boolean;
}

interface FeedbackRow {
  id: string;
  tenant_id: string;
  group_id: string;
  group_name: string | null;
  reporter_id: string;
  reporter_name: string | null;
  type: FeedbackType;
  raw_content: string;
  summary: string | null;
  has_image: boolean;
  image_url: string | null;
  image_summary: string | null;
  image_preview_data_url?: string | null;
  images?: FeedbackImageItem[];
  created_at: string;
}

const toGroup = (r: GroupRow): Group => ({
  id: r.id,
  tenantId: r.tenant_id,
  name: r.name,
  persona: r.persona,
  kbCollection: r.kb_collection,
  webhook: r.webhook,
  replyMode: r.reply_mode,
  enabled: r.enabled,
  createdAt: r.created_at,
  chatid: r.chatid,
  followupEnabled: r.followup_enabled,
  followupWindowMin: r.followup_window_min,
});

const toMcp = (r: McpRow): McpServer => ({
  id: r.id,
  tenantId: r.tenant_id,
  name: r.name,
  transport: r.transport,
  url: r.url,
  auth: r.auth,
  enabled: r.enabled,
  identityPassthrough: r.identity_passthrough,
});

const toAibot = (r: AiBotRow): AiBot => ({
  id: r.id,
  tenantId: r.tenant_id,
  name: r.name,
  botId: r.bot_id,
  secret: r.secret,
  wsUrl: r.ws_url,
  enabled: r.enabled,
});

const toTask = (r: TaskRow): Task => ({
  id: r.id,
  tenantId: r.tenant_id,
  groupId: r.group_id,
  type: r.type,
  cron: r.cron,
  payload: r.payload ?? {},
  enabled: r.enabled,
});

const toFeedback = (r: FeedbackRow): Feedback => ({
  id: r.id,
  tenantId: r.tenant_id,
  groupId: r.group_id,
  groupName: r.group_name,
  reporterId: r.reporter_id,
  reporterName: r.reporter_name,
  type: r.type,
  rawContent: r.raw_content,
  summary: r.summary,
  hasImage: r.has_image,
  imageUrl: r.image_url,
  imageSummary: r.image_summary,
  images: r.images ?? [],
  createdAt: r.created_at,
});

function cleanNullable(value: string | null | undefined): string | null {
  const text = value?.trim();
  return text ? text : null;
}

// ---------------- 群注册表 ----------------

export async function listGroups(ctx: AuthContext, input: { keyword?: string }): Promise<Group[]> {
  const tenant = tenantOf(ctx);
  const kw = input.keyword?.trim();
  const rows = await sql<GroupRow[]>`
    select * from wecom_bot.wb_group
    where tenant_id = ${tenant}
      ${kw ? sql`and (name ilike ${"%" + kw + "%"} or id ilike ${"%" + kw + "%"})` : sql``}
    order by created_at desc
    limit 200
  `;
  return rows.map(toGroup);
}

export async function getGroup(ctx: AuthContext, input: { id: string }): Promise<Group | null> {
  const tenant = tenantOf(ctx);
  const [row] = await sql<GroupRow[]>`
    select * from wecom_bot.wb_group
    where tenant_id = ${tenant} and id = ${input.id}
    limit 1
  `;
  return row ? toGroup(row) : null;
}

export async function upsertGroup(ctx: AuthContext, input: Partial<Group> & { id: string }): Promise<Group> {
  const tenant = tenantOf(ctx);
  const [row] = await sql<GroupRow[]>`
    insert into wecom_bot.wb_group (id, tenant_id, name, persona, kb_collection, webhook, reply_mode, enabled, chatid, followup_enabled, followup_window_min)
    values (
      ${input.id}, ${tenant}, ${input.name ?? null}, ${input.persona ?? null},
      ${input.kbCollection ?? null}, ${input.webhook ?? null},
      ${input.replyMode ?? "command_only"}, ${input.enabled ?? true}, ${input.chatid ?? null},
      ${input.followupEnabled ?? false}, ${input.followupWindowMin ?? 2}
    )
    on conflict (id, tenant_id) do update set
      name          = coalesce(${input.name ?? null}, wb_group.name),
      persona       = coalesce(${input.persona ?? null}, wb_group.persona),
      kb_collection = coalesce(${input.kbCollection ?? null}, wb_group.kb_collection),
      webhook       = coalesce(${input.webhook ?? null}, wb_group.webhook),
      reply_mode    = coalesce(${input.replyMode ?? null}, wb_group.reply_mode),
      enabled       = coalesce(${input.enabled ?? null}, wb_group.enabled),
      chatid        = coalesce(${input.chatid ?? null}, wb_group.chatid),
      followup_enabled    = coalesce(${input.followupEnabled ?? null}, wb_group.followup_enabled),
      followup_window_min = coalesce(${input.followupWindowMin ?? null}, wb_group.followup_window_min)
    returning *
  `;
  await logRun(ctx, { groupId: input.id, kind: "group_upsert", detail: { id: input.id } });
  return toGroup(row!);
}

export async function deleteGroup(ctx: AuthContext, input: { id: string }): Promise<{ id: string }> {
  const tenant = tenantOf(ctx);
  await sql`delete from wecom_bot.wb_group where tenant_id = ${tenant} and id = ${input.id}`;
  await logRun(ctx, { groupId: input.id, kind: "group_delete", detail: { id: input.id } });
  return { id: input.id };
}

// ---------------- MCP server 注册表 ----------------

export async function listMcp(ctx: AuthContext, input: { keyword?: string }): Promise<McpServer[]> {
  const tenant = tenantOf(ctx);
  const kw = input.keyword?.trim();
  const rows = await sql<McpRow[]>`
    select * from wecom_bot.wb_mcp_server
    where tenant_id = ${tenant}
      ${kw ? sql`and (name ilike ${"%" + kw + "%"} or id ilike ${"%" + kw + "%"})` : sql``}
    order by id
    limit 200
  `;
  return rows.map(toMcp);
}

export async function upsertMcp(ctx: AuthContext, input: Partial<McpServer> & { id: string }): Promise<McpServer> {
  const tenant = tenantOf(ctx);
  const [row] = await sql<McpRow[]>`
    insert into wecom_bot.wb_mcp_server (id, tenant_id, name, transport, url, auth, enabled, identity_passthrough)
    values (
      ${input.id}, ${tenant}, ${input.name ?? null},
      ${input.transport ?? "sse"}, ${input.url ?? null}, ${input.auth ?? null}, ${input.enabled ?? true},
      ${input.identityPassthrough ?? false}
    )
    on conflict (id, tenant_id) do update set
      name      = coalesce(${input.name ?? null}, wb_mcp_server.name),
      transport = coalesce(${input.transport ?? null}, wb_mcp_server.transport),
      url       = coalesce(${input.url ?? null}, wb_mcp_server.url),
      auth      = coalesce(${input.auth ?? null}, wb_mcp_server.auth),
      enabled   = coalesce(${input.enabled ?? null}, wb_mcp_server.enabled),
      identity_passthrough = coalesce(${input.identityPassthrough ?? null}, wb_mcp_server.identity_passthrough)
    returning *
  `;
  await logRun(ctx, { kind: "mcp_upsert", detail: { id: input.id } });
  return toMcp(row!);
}

export async function deleteMcp(ctx: AuthContext, input: { id: string }): Promise<{ id: string }> {
  const tenant = tenantOf(ctx);
  await sql`delete from wecom_bot.wb_mcp_server where tenant_id = ${tenant} and id = ${input.id}`;
  await sql`delete from wecom_bot.wb_group_mcp where tenant_id = ${tenant} and mcp_server = ${input.id}`;
  await logRun(ctx, { kind: "mcp_delete", detail: { id: input.id } });
  return { id: input.id };
}

// ---------------- 智能机器人(长连接,多实例)----------------

/** 注:返回明文 secret(运行时连长连接用)。API 面的掩码在 core.listAibots 做。 */
export async function listAibots(ctx: AuthContext, _input: { keyword?: string } = {}): Promise<AiBot[]> {
  const tenant = tenantOf(ctx);
  const rows = await sql<AiBotRow[]>`
    select * from wecom_bot.wb_aibot
    where tenant_id = ${tenant}
    order by created_at desc
    limit 200
  `;
  return rows.map(toAibot);
}

export async function upsertAibot(ctx: AuthContext, input: Partial<AiBot> & { id: string }): Promise<AiBot> {
  const tenant = tenantOf(ctx);
  // secret 传掩码占位 → 视为未改(coalesce 到 null → 保留旧值)
  const secret = input.secret === SECRET_MASK ? null : (input.secret ?? null);
  const [row] = await sql<AiBotRow[]>`
    insert into wecom_bot.wb_aibot (id, tenant_id, name, bot_id, secret, ws_url, enabled)
    values (
      ${input.id}, ${tenant}, ${input.name ?? null}, ${input.botId ?? null},
      ${secret}, ${input.wsUrl ?? "wss://openws.work.weixin.qq.com"}, ${input.enabled ?? true}
    )
    on conflict (id, tenant_id) do update set
      name    = coalesce(${input.name ?? null}, wb_aibot.name),
      bot_id  = coalesce(${input.botId ?? null}, wb_aibot.bot_id),
      secret  = coalesce(${secret}, wb_aibot.secret),
      ws_url  = coalesce(${input.wsUrl ?? null}, wb_aibot.ws_url),
      enabled = coalesce(${input.enabled ?? null}, wb_aibot.enabled)
    returning *
  `;
  await logRun(ctx, { kind: "aibot_upsert", detail: { id: input.id } });
  return toAibot(row!);
}

export async function deleteAibot(ctx: AuthContext, input: { id: string }): Promise<{ id: string }> {
  const tenant = tenantOf(ctx);
  await sql`delete from wecom_bot.wb_aibot where tenant_id = ${tenant} and id = ${input.id}`;
  await logRun(ctx, { kind: "aibot_delete", detail: { id: input.id } });
  return { id: input.id };
}

// ---------------- 每群 MCP 授权白名单 ----------------

/** 覆盖式设置某群授权的 MCP server 列表。 */
export async function setGroupMcp(
  ctx: AuthContext,
  input: { groupId: string; mcpServers: string[] },
): Promise<{ groupId: string; mcpServers: string[] }> {
  const tenant = tenantOf(ctx);
  const wanted = [...new Set(input.mcpServers)];
  await sql.begin(async (tx) => {
    await tx`delete from wecom_bot.wb_group_mcp where tenant_id = ${tenant} and group_id = ${input.groupId}`;
    if (wanted.length > 0) {
      await tx`
        insert into wecom_bot.wb_group_mcp ${tx(
          wanted.map((mcp) => ({ tenant_id: tenant, group_id: input.groupId, mcp_server: mcp })),
        )}
      `;
    }
  });
  await logRun(ctx, { groupId: input.groupId, kind: "group_mcp_set", detail: { mcpServers: wanted } });
  return { groupId: input.groupId, mcpServers: wanted };
}

/** 查询某群已授权的 MCP server id 列表。 */
export async function getGroupMcp(ctx: AuthContext, input: { groupId: string }): Promise<string[]> {
  const tenant = tenantOf(ctx);
  const rows = await sql<{ mcp_server: string }[]>`
    select mcp_server from wecom_bot.wb_group_mcp
    where tenant_id = ${tenant} and group_id = ${input.groupId}
    order by mcp_server
  `;
  return rows.map((r) => r.mcp_server);
}

// ---------------- 定时任务 ----------------

export async function listTasks(ctx: AuthContext, input: { groupId?: string }): Promise<Task[]> {
  const tenant = tenantOf(ctx);
  const rows = await sql<TaskRow[]>`
    select * from wecom_bot.wb_task
    where tenant_id = ${tenant}
      ${input.groupId ? sql`and group_id = ${input.groupId}` : sql``}
    order by id
    limit 200
  `;
  return rows.map(toTask);
}

export async function upsertTask(ctx: AuthContext, input: Partial<Task> & { id: string }): Promise<Task> {
  const tenant = tenantOf(ctx);
  const [row] = await sql<TaskRow[]>`
    insert into wecom_bot.wb_task (id, tenant_id, group_id, type, cron, payload, enabled)
    values (
      ${input.id}, ${tenant}, ${input.groupId ?? null}, ${input.type ?? "daily_summary"},
      ${input.cron ?? null}, ${sql.json((input.payload ?? {}) as Parameters<typeof sql.json>[0])}, ${input.enabled ?? true}
    )
    on conflict (id, tenant_id) do update set
      group_id = ${input.groupId ?? null},
      type     = coalesce(${input.type ?? null}, wb_task.type),
      cron     = ${input.cron ?? null},
      payload  = coalesce(${input.payload ? sql.json(input.payload as Parameters<typeof sql.json>[0]) : null}, wb_task.payload),
      enabled  = coalesce(${input.enabled ?? null}, wb_task.enabled)
    returning *
  `;
  await logRun(ctx, { groupId: input.groupId ?? undefined, kind: "task_upsert", detail: { id: input.id } });
  return toTask(row!);
}

export async function deleteTask(ctx: AuthContext, input: { id: string }): Promise<{ id: string }> {
  const tenant = tenantOf(ctx);
  await sql`delete from wecom_bot.wb_task where tenant_id = ${tenant} and id = ${input.id}`;
  await logRun(ctx, { kind: "task_delete", detail: { id: input.id } });
  return { id: input.id };
}

// ---------------- 群内反馈 ----------------

export async function submitFeedback(ctx: AuthContext, input: SubmitFeedbackInput): Promise<Feedback> {
  const tenant = tenantOf(ctx);
  const rawContent = input.rawContent.trim();
  if (!input.groupId.trim()) throw new Error("反馈缺少 groupId");
  if (!input.reporterId.trim()) throw new Error("反馈缺少 reporterId");
  if (!rawContent) throw new Error("反馈原始内容不能为空");

  const hasImage = input.hasImage ?? !!cleanNullable(input.imageSummary);
  const [row] = await sql<FeedbackRow[]>`
    insert into wecom_bot.wb_feedback (
      id, tenant_id, group_id, group_name, reporter_id, reporter_name, type,
      raw_content, summary, has_image, image_url, image_summary, image_preview_data_url, images
    )
    values (
      ${randomUUID()}, ${tenant}, ${input.groupId.trim()}, ${cleanNullable(input.groupName)},
      ${input.reporterId.trim()}, ${cleanNullable(input.reporterName)}, ${input.type},
      ${rawContent}, ${cleanNullable(input.summary)}, ${hasImage}, ${cleanNullable(input.imageUrl)},
      ${cleanNullable(input.imageSummary)}, ${cleanNullable(input.imagePreviewDataUrl)}, ${sql.json((input.images ?? []) as unknown as Parameters<typeof sql.json>[0])}
    )
    returning *
  `;
  const feedback = toFeedback(row!);
  await logRun(ctx, {
    groupId: feedback.groupId,
    kind: "feedback_submit",
    detail: { id: feedback.id, type: feedback.type, hasImage: feedback.hasImage },
  });
  return feedback;
}

export async function listFeedback(
  ctx: AuthContext,
  input: { groupId?: string; type?: FeedbackType; limit?: number } = {},
): Promise<Feedback[]> {
  const tenant = tenantOf(ctx);
  const parsedLimit = Number(input.limit ?? 100);
  const limit = Number.isFinite(parsedLimit) ? Math.min(Math.max(Math.trunc(parsedLimit), 1), 500) : 100;
  const rows = await sql<FeedbackRow[]>`
    select id, tenant_id, group_id, group_name, reporter_id, reporter_name, type,
           raw_content, summary, has_image, image_url, image_summary, images, created_at
    from wecom_bot.wb_feedback
    where tenant_id = ${tenant}
      ${input.groupId ? sql`and group_id = ${input.groupId}` : sql``}
      ${input.type ? sql`and type = ${input.type}` : sql``}
    order by created_at desc
    limit ${limit}
  `;
  return rows.map(toFeedback);
}

export async function getFeedbackImage(
  ctx: AuthContext,
  input: { id: string },
): Promise<FeedbackImage | null> {
  const tenant = tenantOf(ctx);
  const [row] = await sql<{ id: string; image_url: string | null; image_preview_data_url: string | null; images: FeedbackImageItem[] }[]>`
    select id, image_url, image_preview_data_url, images
    from wecom_bot.wb_feedback
    where tenant_id = ${tenant} and id = ${input.id}
    limit 1
  `;
  return row
    ? { id: row.id, imageUrl: row.image_url, imagePreviewDataUrl: row.image_preview_data_url, images: row.images ?? [] }
    : null;
}

// ---------------- 运行审计 ----------------

/** 写一条 wb_run_log 审计(MCP 调用 / 发送 / 日报 / 错误)。 */
export async function logRun(
  ctx: AuthContext,
  input: { groupId?: string; kind: string; detail?: unknown },
): Promise<void> {
  const tenant = tenantOf(ctx);
  await sql`
    insert into wecom_bot.wb_run_log (tenant_id, group_id, kind, detail)
    values (
      ${tenant}, ${input.groupId ?? null}, ${input.kind},
      ${input.detail === undefined ? null : sql.json(input.detail as Parameters<typeof sql.json>[0])}
    )
  `;
}

// ---------------- 解密 key ----------------

/** 读取当前解密 key(hex)。从 WECOM_KEY_FILE 文件读,不入库、不打印。 */
export function currentKey(): string {
  return readFileSync(WECOM_KEY_FILE, "utf8").trim();
}
