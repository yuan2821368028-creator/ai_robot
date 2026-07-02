import { bffDelete, bffGet, bffPost, bffPut } from '#/api/bff';

/** 企微机器人后端 API（/api/wb/*）。bff 直连，统一 {code,data} 信封由 bff 客户端解包。 */

export type ReplyMode = 'command_only' | 'mention_only' | 'silent';
export type McpTransport = 'http' | 'sse' | 'stdio';
export type TaskType = 'broadcast' | 'daily_summary' | 'mcp_query';
export type FeedbackType = 'bug' | 'suggestion';

export interface FeedbackImageItem {
  previewDataUrl?: null | string;
  summary?: null | string;
  url?: null | string;
}

export interface BotGroup {
  id: string;
  name?: null | string;
  persona?: null | string;
  kbCollection?: null | string;
  webhook?: null | string;
  replyMode: ReplyMode;
  enabled: boolean;
  createdAt?: string;
  /** 智能机器人长连接的群标识(≠ 解密 conversation_id);多群时 @ 路径按它匹配 */
  chatid?: null | string;
  /** 追问接话:回复后窗口内,同一人非@消息也自动接 */
  followupEnabled?: boolean;
  /** 追问窗口(分钟);默认 2 */
  followupWindowMin?: null | number;
}

export interface McpServer {
  id: string;
  name?: null | string;
  transport: McpTransport;
  url?: null | string;
  auth?: null | string;
  /** 身份透传:按每条消息带 X-On-Behalf-Of 头,以发起人身份调用(auth 存 M2M 服务 token) */
  identityPassthrough?: boolean;
  enabled: boolean;
}

export interface BotTask {
  id: string;
  groupId?: null | string;
  type: TaskType;
  cron?: null | string;
  payload?: Record<string, unknown>;
  enabled: boolean;
}

export interface DailyReport {
  groupId: string;
  day: string;
  report: null | string;
}

export interface Feedback {
  id: string;
  tenantId: string;
  groupId: string;
  groupName?: null | string;
  reporterId: string;
  reporterName?: null | string;
  type: FeedbackType;
  rawContent: string;
  summary?: null | string;
  hasImage: boolean;
  imageUrl?: null | string;
  imageSummary?: null | string;
  images?: FeedbackImageItem[];
  createdAt: string;
}

/* ---- groups ---- */
export const listGroups = () => bffGet<BotGroup[]>('/wb/groups');
/** 无 id=新建(POST /wb/groups);有 id=更新(PUT /wb/groups/:id)。 */
export const saveGroup = (body: Partial<BotGroup>) =>
  body.id
    ? bffPut<BotGroup>(`/wb/groups/${body.id}`, body)
    : bffPost<BotGroup>('/wb/groups', body);
export const deleteGroup = (id: string) =>
  bffDelete<{ id: string }>(`/wb/groups/${id}`);

/* ---- 每群 MCP 授权 ---- */
export const getGroupMcp = (id: string) =>
  bffGet<string[]>(`/wb/groups/${id}/mcp`);
export const setGroupMcp = (id: string, mcpServers: string[]) =>
  bffPut<{ groupId: string; mcpServers: string[] }>(`/wb/groups/${id}/mcp`, {
    mcpServers,
  });

/* ---- mcp servers ---- */
export const listMcpServers = () => bffGet<McpServer[]>('/wb/mcp');
export const saveMcpServer = (body: Partial<McpServer>) =>
  body.id
    ? bffPut<McpServer>(`/wb/mcp/${body.id}`, body)
    : bffPost<McpServer>('/wb/mcp', body);
export const deleteMcpServer = (id: string) =>
  bffDelete<{ id: string }>(`/wb/mcp/${id}`);

/* ---- 智能机器人(长连接,多实例) ---- */
export interface AiBot {
  id: string;
  name?: null | string;
  botId?: null | string;
  /** 机密:GET 掩码 ********;保存留掩码=不改 */
  secret?: null | string;
  wsUrl: string;
  enabled: boolean;
}
export const listAibots = () => bffGet<AiBot[]>('/wb/aibots');
export const saveAibot = (body: Partial<AiBot>) =>
  body.id
    ? bffPut<AiBot>(`/wb/aibots/${body.id}`, body)
    : bffPost<AiBot>('/wb/aibots', body);
export const deleteAibot = (id: string) =>
  bffDelete<{ id: string }>(`/wb/aibots/${id}`);

/* ---- tasks ---- */
export const listTasks = () => bffGet<BotTask[]>('/wb/tasks');
export const saveTask = (body: Partial<BotTask>) =>
  body.id
    ? bffPut<BotTask>(`/wb/tasks/${body.id}`, body)
    : bffPost<BotTask>('/wb/tasks', body);
export const deleteTask = (id: string) =>
  bffDelete<{ id: string }>(`/wb/tasks/${id}`);

/* ---- reports ---- */
export const getReport = (groupId: string, day?: string) =>
  bffGet<DailyReport>(
    `/wb/reports/${groupId}${day ? `?day=${encodeURIComponent(day)}` : ''}`,
  );

/* ---- feedback ---- */
export const listFeedback = (params?: {
  groupId?: string;
  limit?: number;
  type?: FeedbackType;
}) => {
  const search = new URLSearchParams();
  if (params?.groupId) search.set('groupId', params.groupId);
  if (params?.type) search.set('type', params.type);
  if (params?.limit) search.set('limit', String(params.limit));
  const qs = search.toString();
  return bffGet<Feedback[]>(`/wb/feedback${qs ? `?${qs}` : ''}`);
};

export const getFeedbackImage = (id: string) =>
  bffGet<{
    id: string;
    imagePreviewDataUrl?: null | string;
    imageUrl?: null | string;
    images?: FeedbackImageItem[];
  }>(`/wb/feedback/${id}/image`);

/* ---- settings ---- */
export interface BotSettings {
  // LLM
  llm_base_url: string;
  llm_api_key: string;
  llm_model: string;
  // 解密
  wecom_data_dir: string;
  wecom_key: string;
  // 全局
  default_persona: string;
  wake_prefix: string;
  /** 机器人名字:群内非@消息含此名也触发(按说话人权限) */
  bot_name: string;
  ignore_senders: string;
  // 限流 / 长消息
  rate_limit_per_min: number;
  long_message_mode: 'image' | 'none' | 'segment';
  long_message_threshold: number;
  // 内容安全 / 联网
  content_safety_keywords: string;
  web_search_enabled: boolean;
  web_search_key: string;
  // Agent
  max_agent_step: number;
  tool_call_timeout_ms: number;
  // 进阶
  context_max_length: number;
  http_proxy: string;
  log_level: 'debug' | 'error' | 'info' | 'warn';
  vision_enabled: boolean;
  voice_enabled: boolean;
  // ERP 服务账号(M2M,身份透传用)
  m2m_token_url: string;
  m2m_client_id: string;
  m2m_client_secret: string;
  m2m_resource: string;
  m2m_scope: string;
  /** ERP API 基址:代发私信 / 解析 userid 经此(ERP 在企微可信 IP) */
  erp_api_base: string;
  // 语音识别(火山引擎/豆包 大模型录音文件极速版)
  volc_app_id: string;
  volc_access_token: string;
  volc_api_key: string;
}

/** GET /api/wb/settings(机密字段返回掩码 ********）。 */
export const getSettings = () => bffGet<BotSettings>('/wb/settings');
/** PUT /api/wb/settings(机密字段传掩码或留空=不改）。 */
export const updateSettings = (patch: Partial<BotSettings>) =>
  bffPut<BotSettings>('/wb/settings', patch);
