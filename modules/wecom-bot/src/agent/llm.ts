/**
 * LLM 客户端(OpenAI 兼容)。运行时从 loadSettings() 取 llm_base_url/llm_api_key/llm_model(为空回退 env),调网关的 /chat/completions。settings.http_proxy 非空时经 undici ProxyAgent 走代理。
 * 支持 function-calling:传 tools 则返回 toolCalls,否则返回 text。实现 agent 负责请求拼装与流式/非流式。
 */
import { ProxyAgent } from "undici";
import type { LlmMessage, ToolDef } from "../types.js";
import { loadSettings } from "../core/settings.js";

/** OpenAI tool_call 透传形状(role=assistant.tool_calls 元素)。 */
interface OpenAiToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

/** ToolDef → OpenAI tools[] 元素。 */
function toOpenAiTool(t: ToolDef) {
  return {
    type: "function" as const,
    function: {
      name: t.name,
      description: t.description ?? "",
      parameters: t.parameters,
    },
  };
}

/**
 * 一轮对话补全。
 * @param messages 对话历史
 * @param tools 可选工具列表(传入则开启 function-calling)
 * @returns text(模型自然语言回复)与/或 toolCalls(模型请求调用的工具,透传 OpenAI 形状)
 */
export async function chat(
  messages: LlmMessage[],
  tools?: ToolDef[],
): Promise<{ text?: string; toolCalls?: unknown[] }> {
  const settings = await loadSettings();

  const body: Record<string, unknown> = {
    model: settings.llm_model,
    messages,
  };
  if (tools && tools.length > 0) {
    body.tools = tools.map(toOpenAiTool);
    body.tool_choice = "auto";
  }

  const dispatcher = settings.http_proxy ? new ProxyAgent(settings.http_proxy) : undefined;

  const res = await fetch(`${settings.llm_base_url}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${settings.llm_api_key}`,
    },
    body: JSON.stringify(body),
    ...(dispatcher ? { dispatcher } : {}),
  } as RequestInit & { dispatcher?: ProxyAgent });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`LLM ${res.status} ${res.statusText}: ${detail.slice(0, 500)}`);
  }

  const data = (await res.json()) as {
    choices?: Array<{
      message?: {
        content?: string | null;
        tool_calls?: OpenAiToolCall[];
      };
    }>;
  };

  const msg = data.choices?.[0]?.message;
  const toolCalls = msg?.tool_calls;
  return {
    text: msg?.content ?? undefined,
    toolCalls: toolCalls && toolCalls.length > 0 ? toolCalls : undefined,
  };
}
