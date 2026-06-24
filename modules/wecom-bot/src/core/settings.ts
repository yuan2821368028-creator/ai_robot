/**
 * 模块运行设置(唯一真源)。租户级 KV(wecom_bot.wb_config)覆盖 env 默认。
 * 运行时(Poller/Agent/LLM)调 loadSettings(tenantId) 取生效值,带 10s 内存缓存避免每条消息打库。
 * API 面经 core.getSettings/updateSettings:GET 走 getSettingsForDisplay(机密掩码),PUT 走 updateSettings(掩码占位不覆盖)。
 * 数据访问模式同 registry.ts:@platform/sdk 的 sql/tenantOf,写后 logRun 审计(detail 不含机密明文)。
 */
import { readFileSync } from "node:fs";
import { sql, tenantOf, type AuthContext } from "@platform/sdk";
import {
  LLM_BASE_URL,
  LLM_API_KEY,
  LLM_MODEL,
  WECOM_DATA_DIR,
  WECOM_KEY_FILE,
} from "../config.js";
import { logRun } from "./registry.js";

export type LongMessageMode = "none" | "segment" | "image";
export type LogLevel = "debug" | "info" | "warn" | "error";

/**
 * 模块全部可配置项。字段名 = wb_config.key(snake_case,直接做 KV 主键)。
 * 机密字段:llm_api_key / wecom_key / web_search_key —— GET 时掩码,PUT 传掩码占位则不覆盖。
 */
export interface Settings {
  // --- P0 LLM ---
  llm_base_url: string;
  /** 机密 */
  llm_api_key: string;
  llm_model: string;
  // --- P0 解密 ---
  wecom_data_dir: string;
  /** hex,机密。默认读 WECOM_KEY_FILE 文件内容 */
  wecom_key: string;
  // --- P0 全局 ---
  /** 无群人设时的兜底人设 */
  default_persona: string;
  /** 唤醒前缀,默认 "/" */
  wake_prefix: string;
  /** 机器人名字:群里非@消息含此名也触发(按说话人权限),默认 "小助手" */
  bot_name: string;
  /** 逗号分隔,防环(忽略这些发送者) */
  ignore_senders: string;
  // --- P1 限流 ---
  /** 护企微 webhook 20条/分 */
  rate_limit_per_min: number;
  // --- P1 长消息 ---
  long_message_mode: LongMessageMode;
  /** 字符阈值 */
  long_message_threshold: number;
  // --- P1 内容安全 ---
  /** 逗号/换行分隔;输出命中则拦截或打码 */
  content_safety_keywords: string;
  // --- P1 联网搜索 ---
  web_search_enabled: boolean;
  /** tavily key,机密 */
  web_search_key: string;
  // --- P1 Agent ---
  max_agent_step: number;
  tool_call_timeout_ms: number;
  // --- P2 进阶 ---
  /** 0 = 不保留多轮 */
  context_max_length: number;
  http_proxy: string;
  log_level: LogLevel;
  /** 待图片消息 */
  vision_enabled: boolean;
  /** 待语音消息 */
  voice_enabled: boolean;
  // --- ERP 服务账号(M2M):身份透传时用 client_credentials 取服务 token ---
  /** Logto token 端点,如 https://<logto>/oidc/token */
  m2m_token_url: string;
  m2m_client_id: string;
  /** 机密 */
  m2m_client_secret: string;
  /** API 资源标识(Logto resource indicator,如 https://api.robot-erp.local) */
  m2m_resource: string;
  /** scope(可空,如 all) */
  m2m_scope: string;
  /** ERP API 基址,如 https://platform.tegene.com/api —— 代发私信/解析 userid 经此(ERP 在可信 IP) */
  erp_api_base: string;
  // --- 语音识别(火山引擎/豆包 大模型录音文件极速版)---
  /** 火山应用 AppID(旧版控制台双 header 模式;标识非机密) */
  volc_app_id: string;
  /** 火山 Access Token(旧版,机密) */
  volc_access_token: string;
  /** 火山新版控制台单个 API Key(机密;与 app_id+access_token 二选一) */
  volc_api_key: string;
}

/** 机密字段:GET 掩码、PUT 掩码占位不覆盖、审计不落明文。 */
const SECRET_KEYS = ["llm_api_key", "wecom_key", "web_search_key", "m2m_client_secret", "volc_access_token", "volc_api_key"] as const satisfies readonly (keyof Settings)[];
const SECRET_SET = new Set<keyof Settings>(SECRET_KEYS);

/** GET 时机密字段有值返回的占位;PUT 收到此占位视为"未改"跳过。 */
export const SECRET_MASK = "********";

/** 读 WECOM_KEY_FILE 文件内容作为 wecom_key 默认;文件缺失/读不到则空。不抛。 */
function defaultWecomKey(): string {
  if (!WECOM_KEY_FILE) return "";
  try {
    return readFileSync(WECOM_KEY_FILE, "utf8").trim();
  } catch {
    return "";
  }
}

/** 从 env 派生的默认设置。wb_config 行覆盖其上。 */
export const DEFAULTS: Settings = {
  llm_base_url: LLM_BASE_URL,
  llm_api_key: LLM_API_KEY,
  llm_model: LLM_MODEL,
  wecom_data_dir: WECOM_DATA_DIR,
  wecom_key: defaultWecomKey(),
  default_persona: "",
  wake_prefix: "/",
  bot_name: "小助手",
  ignore_senders: "",
  rate_limit_per_min: 20,
  long_message_mode: "none",
  long_message_threshold: 600,
  content_safety_keywords: "",
  web_search_enabled: false,
  web_search_key: "",
  max_agent_step: 6,
  tool_call_timeout_ms: 30000,
  context_max_length: 0,
  http_proxy: "",
  log_level: "info",
  vision_enabled: false,
  voice_enabled: false,
  m2m_token_url: "",
  m2m_client_id: "",
  m2m_client_secret: "",
  m2m_resource: "",
  m2m_scope: "",
  erp_api_base: "",
  volc_app_id: "",
  volc_access_token: "",
  volc_api_key: "",
};

// ---------------- 内存缓存(TTL 10s) ----------------

const CACHE_TTL_MS = 10_000;
const cache = new Map<string, { value: Settings; expires: number }>();

/** 更新后调用以清缓存,让下次 loadSettings 立刻读到新值。 */
export function invalidateSettings(tenantId = "default"): void {
  cache.delete(tenantId);
}

interface ConfigRow {
  key: string;
  value: unknown;
}

/** 从 wb_config 读该租户所有行,覆盖到 DEFAULTS 上(仅覆盖已知字段)。 */
async function fetchSettings(tenantId: string): Promise<Settings> {
  const rows = await sql<ConfigRow[]>`
    select key, value from wecom_bot.wb_config
    where tenant_id = ${tenantId}
  `;
  const merged: Settings = { ...DEFAULTS };
  for (const r of rows) {
    if (r.key in merged && r.value !== null && r.value !== undefined) {
      (merged as unknown as Record<string, unknown>)[r.key] = r.value;
    }
  }
  return merged;
}

/**
 * 取生效设置(DEFAULTS + wb_config 覆盖),带 10s 缓存。运行时热路径用此读 —— 含机密明文,不要直接回 API。
 */
export async function loadSettings(tenantId = "default"): Promise<Settings> {
  const hit = cache.get(tenantId);
  if (hit && hit.expires > Date.now()) return hit.value;
  const value = await fetchSettings(tenantId);
  cache.set(tenantId, { value, expires: Date.now() + CACHE_TTL_MS });
  return value;
}

// ---------------- API 面:展示(掩码)与更新 ----------------

/** 给 API GET 用:机密字段有值返回掩码占位,无值返回 ""。非机密原样。 */
export async function getSettingsForDisplay(ctx: AuthContext, _input?: unknown): Promise<Settings> {
  const tenant = tenantOf(ctx);
  const s = await loadSettings(tenant);
  const out: Settings = { ...s };
  for (const k of SECRET_KEYS) {
    out[k] = s[k] ? SECRET_MASK : ("" as never);
  }
  return out;
}

/**
 * 更新设置:patch 里非 undefined 字段逐 key upsert 进 wb_config。
 * 机密字段若传的是掩码占位(SECRET_MASK)则跳过(不覆盖已存值)。写完清缓存 + logRun(detail 不含机密明文)。
 */
export async function updateSettings(ctx: AuthContext, patch: Partial<Settings>): Promise<Settings> {
  const tenant = tenantOf(ctx);
  const writtenKeys: string[] = [];

  await sql.begin(async (tx) => {
    for (const key of Object.keys(patch) as (keyof Settings)[]) {
      const value = patch[key];
      if (value === undefined) continue;
      if (!(key in DEFAULTS)) continue; // 忽略未知字段
      if (SECRET_SET.has(key) && value === SECRET_MASK) continue; // 掩码占位 = 未改,不覆盖
      await tx`
        insert into wecom_bot.wb_config (tenant_id, key, value)
        values (${tenant}, ${key}, ${sql.json(value as Parameters<typeof sql.json>[0])})
        on conflict (tenant_id, key) do update set value = excluded.value
      `;
      writtenKeys.push(key);
    }
  });

  invalidateSettings(tenant);
  await logRun(ctx, { kind: "settings_update", detail: { keys: writtenKeys } });
  return getSettingsForDisplay(ctx);
}
