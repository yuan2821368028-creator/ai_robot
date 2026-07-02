/**
 * wecom-bot 共享类型契约。
 * 这是并行实现的【接口锚点】:解密 / 轮询 / 渠道 / Agent / MCP / 日报 / 任务 / API 各 agent 都 import 本文件。
 * 改这里会牵动所有实现侧,改前先对齐。行内字段 = wb_* 表列(见 db/migrations/0001_wecom_bot.sql)。
 */

export type ReplyMode = "command_only" | "mention_only" | "silent";
export type McpTransport = "sse" | "stdio" | "http";
export type TaskType = "daily_summary" | "mcp_query" | "broadcast";
export type FeedbackType = "bug" | "suggestion";

export interface FeedbackImageItem {
  url?: string | null;
  summary?: string | null;
  previewDataUrl?: string | null;
}

/** 企微群注册项。id = 群会话 conversation_id。对应 wb_group。 */
export interface Group {
  id: string;
  tenantId: string;
  name?: string | null;
  /** 该群 Agent 人设 / system prompt */
  persona?: string | null;
  /** 知识库 collection 名;为空=不挂知识库 */
  kbCollection?: string | null;
  /** 企微群机器人 Webhook 回写地址 */
  webhook?: string | null;
  replyMode: ReplyMode;
  enabled: boolean;
  createdAt?: string;
  /** 智能机器人长连接回调的群标识(≠ 解密 conversation_id);aibot 路径按它匹配群 */
  chatid?: string | null;
  /** 追问接话:机器人回复后,窗口内同一人的非@消息也自动接 */
  followupEnabled?: boolean;
  /** 追问窗口(分钟);默认 2 */
  followupWindowMin?: number;
}

/** 官方智能机器人(长连接)注册项。对应 wb_aibot。可配多个,各跑独立长连接。 */
export interface AiBot {
  id: string;
  tenantId: string;
  name?: string | null;
  /** 企微智能机器人 BotID */
  botId?: string | null;
  /** Secret,机密(API 掩码;运行时用明文连长连接) */
  secret?: string | null;
  /** 长连接 WS 地址 */
  wsUrl: string;
  enabled: boolean;
}

/** MCP server 注册项。对应 wb_mcp_server。 */
export interface McpServer {
  id: string;
  tenantId: string;
  name?: string | null;
  transport: McpTransport;
  /** stdio 时可为空;sse/http 时为端点 URL */
  url?: string | null;
  /** 鉴权串(Bearer token 等);透传模式下为机器人自己的 M2M 服务 token */
  auth?: string | null;
  /** 身份透传:为 true 时按每条消息带 X-On-Behalf-Of:<发起人 id> 头,以发起人身份调用 */
  identityPassthrough: boolean;
  enabled: boolean;
}

/** 定时任务项。对应 wb_task。payload 形状随 type 而定。 */
export interface Task {
  id: string;
  tenantId: string;
  groupId?: string | null;
  type: TaskType;
  cron?: string | null;
  payload: Record<string, unknown>;
  enabled: boolean;
}

/** 群内反馈记录。对应 wb_feedback。 */
export interface Feedback {
  id: string;
  tenantId: string;
  groupId: string;
  groupName?: string | null;
  reporterId: string;
  reporterName?: string | null;
  type: FeedbackType;
  rawContent: string;
  summary?: string | null;
  hasImage: boolean;
  imageUrl?: string | null;
  imageSummary?: string | null;
  images?: FeedbackImageItem[];
  createdAt: string;
}

export interface SubmitFeedbackInput {
  groupId: string;
  groupName?: string | null;
  reporterId: string;
  reporterName?: string | null;
  type: FeedbackType;
  rawContent: string;
  summary?: string | null;
  hasImage?: boolean;
  imageUrl?: string | null;
  imageSummary?: string | null;
  imagePreviewDataUrl?: string | null;
  images?: FeedbackImageItem[];
}

export interface FeedbackImage {
  id: string;
  imageUrl?: string | null;
  imagePreviewDataUrl?: string | null;
  images?: FeedbackImageItem[];
}

/**
 * 统一消息格式:本地 DB 解密后,各消息类型归一到这一个形状。
 * 轮询/日报/Agent 全程只认它,不直接接触 wxsqlite 行结构。
 */
export interface UnifiedMessage {
  groupId: string;
  senderId: string;
  senderName: string;
  /** 发送者手机号(解密 user.db);名字唤醒按手机号认人(ERP OBO 可吃手机号),免@ */
  mobile?: string;
  text: string;
  /** 消息时间,epoch 毫秒 */
  ts: number;
  /** 语音消息(content_type=16):已定位的本机 SILK .dat 路径;上层解码+ASR 填回 text。未缓存则不设。 */
  voiceSilkPath?: string;
}

/** LLM 对话消息(OpenAI 兼容形状)。 */
export interface LlmMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string;
  /** assistant 发起的工具调用(透传 OpenAI tool_calls) */
  tool_calls?: unknown[];
  /** role=tool 时,对应的 tool_call id */
  tool_call_id?: string;
  /** role=tool 时,工具名 */
  name?: string;
}

/**
 * 工具定义(OpenAI function-calling 兼容)。McpManager.listTools 把 MCP 工具映射成这个形状喂给 LLM。
 * name 全局唯一(建议 `<mcpServerId>__<toolName>`),parameters 为 JSON Schema。
 */
export interface ToolDef {
  name: string;
  description?: string;
  /** JSON Schema(对象);来自 MCP tool 的 inputSchema */
  parameters: Record<string, unknown>;
  /** 该工具属于哪个 MCP server(路由 call 用) */
  serverId: string;
}
