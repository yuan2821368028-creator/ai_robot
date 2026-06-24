/**
 * 5 维 LLM-as-Judge 评分核心（纯算力，无 DB）。复刻 EngineSeen scoring/{dimensions,judge}.py。
 * judge 引擎固定 gpt-5.5、temperature 0、json_object、2x 退避重试，失败兜底 score=0.5/confidence=0。
 */
import { chatComplete } from "./llm.js";
import { renderJudgePrompt } from "./templates.js";
import { retryAsync } from "./util.js";
import type { EngineRuntimeConfig } from "./types.js";
import type { EngineBrand, Question } from "./domain.js";

export const JUDGE_ENGINE_ID = "gpt-5.5";
export const JUDGE_PROMPT_VERSION = "v1";
export const JUDGE_SYSTEM_PROMPT =
  "你是一个客观、严格的评分员。请严格按用户给出的评分要求,输出 JSON,字段必须包含 score(0-1 浮点数)、" +
  "confidence(0-1 浮点数)、reasoning(中文)。不要输出 JSON 以外的任何文本。";

/** 维度 → 适用问题。对应 scoring/dimensions.DIMENSIONS。 */
export const DIMENSIONS: Record<string, string[]> = {
  facts_accuracy: ["q1_intro", "q2_signature_products"],
  sentiment: ["q1_intro", "q4_competitor_comparison", "q5_weakness"],
  competitor_mention_rate: ["q4_competitor_comparison"],
  unprompted_top3_hit: ["q3_unprompted_recommendation"],
  weakness_detection: ["q5_weakness"],
};

export function appliesTo(questionId: string): string[] {
  return Object.entries(DIMENSIONS)
    .filter(([, qs]) => qs.includes(questionId))
    .map(([dim]) => dim);
}

function clamp01(x: unknown): number {
  const v = typeof x === "number" ? x : Number(x);
  if (!Number.isFinite(v)) return 0.5;
  return Math.max(0, Math.min(1, v));
}

export interface JudgeOutcome {
  score: number;
  confidence: number;
  reasoning: string;
  raw: unknown | null;
}

/** 对一条回答的某个维度评分（纯算力，judge 运行时配置由调用方传入）。 */
export async function judgeOne(
  judgeCfg: EngineRuntimeConfig,
  dimension: string,
  brand: EngineBrand,
  question: Question,
  responseText: string,
  nameLookup: Record<string, string>,
): Promise<JudgeOutcome> {
  const rendered = renderJudgePrompt(dimension, brand, question, responseText, nameLookup);
  try {
    const { value } = await retryAsync(
      async () => {
        const r = await chatComplete({
          baseURL: judgeCfg.baseURL ?? "",
          apiKey: judgeCfg.apiKey,
          model: judgeCfg.model,
          system: JUDGE_SYSTEM_PROMPT,
          user: rendered,
          temperature: 0,
          topP: 1,
          maxTokens: 400,
          responseFormat: { type: "json_object" },
        });
        const parsed = JSON.parse(r.content || "{}") as { score?: unknown; confidence?: unknown; reasoning?: unknown };
        return {
          score: clamp01(parsed.score),
          confidence: clamp01(parsed.confidence ?? 0.5),
          reasoning: String(parsed.reasoning ?? "").slice(0, 2000),
          raw: r.raw,
        };
      },
      { attempts: 2, minMs: 2000, maxMs: 8000 },
    );
    return value;
  } catch (e) {
    return { score: 0.5, confidence: 0, reasoning: `judge_failed: ${(e as Error).message}`.slice(0, 2000), raw: null };
  }
}
