/** 单次扫描（纯算力，无 DB）。复刻 EngineSeen scan.scan_one（3x 退避重试）。 */
import { chatComplete } from "./llm.js";
import { renderQuestionPrompt } from "./templates.js";
import { retryAsync } from "./util.js";
import type { Engine, EngineRuntimeConfig } from "./types.js";
import type { EngineBrand, Question, ScanResult } from "./domain.js";

export function computeCost(engine: Engine, tin: number | null, tout: number | null): number | null {
  const ci = engine.cost_input_per_1k_tokens;
  const co = engine.cost_output_per_1k_tokens;
  if (ci == null && co == null) return null;
  return ((tin ?? 0) / 1000) * (ci ?? 0) + ((tout ?? 0) / 1000) * (co ?? 0);
}

/** 1 品牌 × 1 引擎 × 1 问题，3 次指数退避重试。失败也产出 ScanResult(status=failed)。 */
export async function scanOne(
  cfg: EngineRuntimeConfig,
  engine: Engine,
  brand: EngineBrand,
  question: Question,
  systemPrompt: string,
  systemPromptId: string,
  nameLookup: Record<string, string>,
): Promise<ScanResult> {
  const startedAt = new Date().toISOString();
  const scanId = `${brand.id}__${engine.id}__${question.id}__${startedAt}__${Math.random().toString(36).slice(2, 8)}`;
  const prompt = renderQuestionPrompt(question, brand, nameLookup);
  const t0 = Date.now();
  const base = {
    scan_id: scanId,
    started_at: startedAt,
    brand_id: brand.id,
    engine_id: engine.id,
    engine_litellm_model: engine.litellm_model,
    question_id: question.id,
    prompt_template_version: question.version,
    prompt_rendered: prompt,
    system_prompt_id: systemPromptId,
    temperature: cfg.temperature,
    top_p: cfg.topP,
    max_tokens: cfg.maxTokens,
  };
  try {
    const { value, retries } = await retryAsync(
      () =>
        chatComplete({
          baseURL: cfg.baseURL ?? "",
          apiKey: cfg.apiKey,
          model: cfg.model,
          system: systemPrompt,
          user: prompt,
          temperature: cfg.temperature,
          topP: cfg.topP,
          maxTokens: cfg.maxTokens,
        }),
      { attempts: 3, minMs: 2000, maxMs: 10000 },
    );
    return {
      ...base,
      engine_model_version: value.model,
      response: value.content,
      raw_response: value.raw,
      tokens_in: value.tokensIn,
      tokens_out: value.tokensOut,
      cost_usd: computeCost(engine, value.tokensIn, value.tokensOut),
      latency_ms: Date.now() - t0,
      status: retries > 0 ? "retry" : "ok",
      retries,
      error: null,
      finished_at: new Date().toISOString(),
    };
  } catch (e) {
    return {
      ...base,
      engine_model_version: null,
      response: null,
      raw_response: null,
      tokens_in: null,
      tokens_out: null,
      cost_usd: null,
      latency_ms: Date.now() - t0,
      status: "failed",
      retries: 2,
      error: (e as Error).message.slice(0, 1000),
      finished_at: new Date().toISOString(),
    };
  }
}
