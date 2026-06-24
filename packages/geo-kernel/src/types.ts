/** 引擎配置类型（对应 data/engines.yaml）+ 合并后的运行时配置。 */

export type EngineRegion = "cn" | "global" | "search";

export interface Engine {
  id: string;
  region: EngineRegion;
  provider: string;
  litellm_model: string;
  api_base?: string;
  requires_api_key?: boolean;
  api_key_env?: string;
  tutorial_url?: string;
  register_url?: string;
  description_zh?: string;
  description_en?: string;
  strengths_zh?: string[];
  cost_input_per_1k_tokens?: number;
  cost_output_per_1k_tokens?: number;
  is_proxy?: boolean;
  proxy_url_user_configurable?: boolean;
  enabled?: boolean;
  temperature?: number;
  top_p?: number;
  max_tokens?: number;
}

export interface EngineSet {
  version: number;
  locked_at: string;
  locked_until: string;
  common_system_prompt_id: string;
  engines: Engine[];
}

/** yaml 默认 + DB secret + env key 合并后的运行时配置（含明文 key，仅内部使用）。 */
export interface EngineRuntimeConfig {
  engineId: string;
  provider: string;
  /** 发给 OpenAI 兼容端点的 model（已剥离 litellm 的 "provider/" 前缀）。 */
  model: string;
  baseURL: string | null;
  apiKey: string | null;
  enabled: boolean;
  temperature: number;
  topP: number;
  maxTokens: number;
  region: EngineRegion;
  isProxy: boolean;
}
