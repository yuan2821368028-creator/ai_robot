/** 扫描/评分领域类型（与平台无关的纯数据形状）。 */

/** 调用方传入的品牌（kernel 不查 DB；judge 用其作 ground truth）。 */
export interface EngineBrand {
  id: string;
  cn: string;
  en: string;
  aliases: string[];
  category: string;
  sub_category: string;
  bucket?: string;
  hq?: string | null;
  founded?: number | null;
  positioning: string;
  signature_products: string[];
  competitors: string[];
  locale?: string;
}

export interface Question {
  id: string;
  version: number;
  template: string;
  design_purpose: string;
  divergence_dimension?: string;
  expected_low_divergence?: boolean;
  estimated_tokens_out?: number;
}

export interface QuestionSet {
  version: number;
  questions: Question[];
}

/** 一次扫描产出（对应 scan_records 一行）。 */
export interface ScanResult {
  scan_id: string;
  started_at: string;
  brand_id: string;
  engine_id: string;
  engine_litellm_model: string;
  engine_model_version: string | null;
  question_id: string;
  prompt_template_version: number;
  prompt_rendered: string;
  system_prompt_id: string;
  response: string | null;
  raw_response: unknown | null;
  temperature: number;
  top_p: number;
  max_tokens: number;
  tokens_in: number | null;
  tokens_out: number | null;
  cost_usd: number | null;
  latency_ms: number | null;
  status: "ok" | "retry" | "failed";
  retries: number;
  error: string | null;
  finished_at: string | null;
}

/** 一条维度评分（对应 scan_scores 一行）。 */
export interface ScoreResult {
  score_id: string;
  scan_id: string;
  brand_id: string;
  engine_id: string;
  question_id: string;
  dimension: string;
  score: number;
  confidence: number;
  reasoning: string;
  judge_model: string;
  judge_prompt_version: string;
  scored_at: string;
  raw_judge_response: unknown | null;
}

export interface ScanSummary {
  started_at: string;
  finished_at: string;
  brands: number;
  calls: number;
  ok: number;
  retry: number;
  failed: number;
  cost_usd: number;
}

/** 未评分/最新扫描记录（评分用）。 */
export interface ScanRow {
  scan_id: string;
  brand_id: string;
  engine_id: string;
  question_id: string;
  response: string;
}
