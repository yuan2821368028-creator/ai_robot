/**
 * OpenAI 兼容 Chat Completions 客户端（零依赖 fetch）。
 * EngineSeen 的 20 个引擎全是 OpenAI 兼容端点（各家 /v1 + xAAPI 中转），
 * 直连 {baseURL}/chat/completions，忠实复刻 litellm-over-OpenAI-compatible。
 */
import type { EngineRuntimeConfig } from "./types.js";

export interface ChatInput {
  baseURL: string;
  apiKey: string | null;
  model: string;
  system: string;
  user: string;
  temperature: number;
  topP?: number;
  maxTokens?: number;
  responseFormat?: { type: "json_object" };
  timeoutMs?: number;
}

export interface ChatResult {
  content: string;
  model: string | null;
  tokensIn: number | null;
  tokensOut: number | null;
  raw: unknown;
}

export async function chatComplete(input: ChatInput): Promise<ChatResult> {
  const url = `${input.baseURL.replace(/\/$/, "")}/chat/completions`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 60_000);
  try {
    const resp = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(input.apiKey ? { authorization: `Bearer ${input.apiKey}` } : {}),
      },
      body: JSON.stringify({
        model: input.model,
        messages: [
          { role: "system", content: input.system },
          { role: "user", content: input.user },
        ],
        temperature: input.temperature,
        top_p: input.topP ?? 1.0,
        max_tokens: input.maxTokens ?? 1000,
        ...(input.responseFormat ? { response_format: input.responseFormat } : {}),
      }),
      signal: controller.signal,
    });
    if (!resp.ok) {
      const body = await resp.text().catch(() => "");
      throw new Error(`LLM HTTP ${resp.status}: ${body.slice(0, 500)}`);
    }
    const data = (await resp.json()) as {
      model?: string;
      choices?: { message?: { content?: string } }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    return {
      content: data.choices?.[0]?.message?.content ?? "",
      model: data.model ?? null,
      tokensIn: data.usage?.prompt_tokens ?? null,
      tokensOut: data.usage?.completion_tokens ?? null,
      raw: data,
    };
  } finally {
    clearTimeout(timer);
  }
}

export interface PingResult {
  ok: boolean;
  latencyMs: number;
  error: string | null;
}

/** 用一次极小调用验证引擎连通性（key/base 是否可用）。 */
export async function pingEngine(cfg: EngineRuntimeConfig): Promise<PingResult> {
  const startedAt = Date.now();
  try {
    if (!cfg.baseURL) throw new Error("missing api_base");
    await chatComplete({
      baseURL: cfg.baseURL,
      apiKey: cfg.apiKey,
      model: cfg.model,
      system: "You are a connectivity probe. Reply with the single character: 1",
      user: "1",
      temperature: 0,
      maxTokens: 4,
      timeoutMs: 20_000,
    });
    return { ok: true, latencyMs: Date.now() - startedAt, error: null };
  } catch (e) {
    return { ok: false, latencyMs: Date.now() - startedAt, error: (e as Error).message.slice(0, 500) };
  }
}
