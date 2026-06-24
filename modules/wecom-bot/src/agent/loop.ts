/**
 * Agent 主循环(function-calling)。组装群人设 system + 用户消息 → chat,若模型请求工具则经 McpManager 执行、
 * 回灌结果、再问,直到模型给出自然语言回复。返回最终文本(交给 webhook 回写)。
 * 实现 agent 负责:人设/知识库注入、工具白名单(group 已授权的 MCP)、最大轮次、run_log 审计。
 */
import type { Group, LlmMessage, ToolDef } from "../types.js";
import { loadSettings, type Settings } from "../core/settings.js";
import { chat } from "./llm.js";
import type { McpManager } from "./mcp.js";
import { getServiceToken } from "./service-token.js";

/** 合成联网搜索工具名(不走 MCP,直连 tavily)。 */
const WEB_SEARCH_TOOL = "web_search";

/** OpenAI tool_call 透传形状(llm.chat 返回的 toolCalls 元素)。 */
interface OpenAiToolCall {
  id: string;
  type: "function";
  function: { name: string; arguments: string };
}

/** 把 Promise 包一层超时:超时则 reject(Error)。 */
function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  if (!(ms > 0)) return p;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label}超时(${ms}ms)`)), ms);
    p.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      },
    );
  });
}

/** tavily 联网搜索:直接 POST,取结果文本回灌(不走 MCP)。 */
async function webSearch(query: string, apiKey: string): Promise<string> {
  const res = await fetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ api_key: apiKey, query, max_results: 5 }),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    return `联网搜索失败: ${res.status} ${res.statusText} ${detail.slice(0, 300)}`.trim();
  }
  const data = (await res.json()) as {
    answer?: string | null;
    results?: Array<{ title?: string; url?: string; content?: string }>;
  };
  const parts: string[] = [];
  if (data.answer) parts.push(data.answer);
  for (const r of data.results ?? []) {
    parts.push(`- ${r.title ?? ""} ${r.url ?? ""}\n  ${r.content ?? ""}`.trim());
  }
  return parts.join("\n") || "(联网搜索无结果)";
}

/** 输出内容安全:命中关键词则打码命中词;关键词为空则原样返回。 */
function applyContentSafety(text: string, keywordsRaw: string): string {
  const keywords = keywordsRaw
    .split(/[,,\n]/)
    .map((k) => k.trim())
    .filter(Boolean);
  if (keywords.length === 0) return text;
  let out = text;
  for (const kw of keywords) {
    if (out.includes(kw)) out = out.split(kw).join("*".repeat(kw.length));
  }
  return out;
}

/** 把授权工具目录渲染成 system 里的一段清单,辅助模型选工具。 */
function renderToolCatalog(tools: ToolDef[]): string {
  if (tools.length === 0) return "(本群未授权任何工具)";
  return tools.map((t) => `- ${t.name}: ${t.description ?? ""}`.trimEnd()).join("\n");
}

function buildSystem(group: Group, tools: ToolDef[], settings: Settings): string {
  const persona =
    group.persona?.trim() || settings.default_persona?.trim() || "你是一个企业微信群内的业务助手。";
  return [
    persona,
    "",
    "你可以调用以下工具来查询公司接口、知识库等真实数据:",
    renderToolCatalog(tools),
    "",
    "规则:",
    "- 回答业务问题时,只能依据工具返回的数据,不得编造、不得臆测接口结果或知识库内容。",
    "- 工具能查到就调用工具;查不到或无授权工具,直接说明无法获取,不要瞎编。",
    "- 用简洁的中文回答群成员。",
  ].join("\n");
}

/** MCP call 返回(可能是 CallToolResult)归一化成喂回 LLM 的纯文本。 */
function stringifyToolResult(result: unknown): string {
  const r = result as { content?: Array<Record<string, unknown>>; isError?: boolean } | undefined;
  if (r && Array.isArray(r.content)) {
    const text = r.content
      .map((c) => {
        if (c.type === "text" && typeof c.text === "string") return c.text;
        return JSON.stringify(c);
      })
      .join("\n");
    return r.isError ? `工具报错: ${text}` : text;
  }
  return typeof result === "string" ? result : JSON.stringify(result);
}

/**
 * 跑一轮 Agent 对话。
 * @param group 群配置(提供人设 persona、知识库 kbCollection、授权工具来源)
 * @param userText 用户输入文本
 * @param mcp 已连接的 MCP 管理器(供工具调用)
 * @returns 最终回复文本
 */
export async function runAgent(
  group: Group,
  userText: string,
  mcp: McpManager,
  /** 该群授权的 MCP server id 白名单;省略=用全部已连接(向后兼容)。空数组=该群不给任何工具。 */
  allowServerIds?: string[],
  /** 发起人 id;透传给身份透传型 MCP server(X-On-Behalf-Of),以发起人身份调用。 */
  senderId = "",
): Promise<string> {
  const settings = await loadSettings(group.tenantId);
  const maxRounds = settings.max_agent_step > 0 ? settings.max_agent_step : 6;
  const webSearchOn = settings.web_search_enabled && !!settings.web_search_key;

  // ERP 服务账号 token(身份透传型 MCP server 用作 Authorization;未配齐则为空,回退 server.auth)。
  const serviceToken = await getServiceToken({
    tokenUrl: settings.m2m_token_url,
    clientId: settings.m2m_client_id,
    clientSecret: settings.m2m_client_secret,
    resource: settings.m2m_resource,
    scope: settings.m2m_scope,
  }).catch((e) => {
    console.error("[wecom-bot] M2M token:", (e as Error).message);
    return "";
  });

  // per-message 工具会话:静态授权工具 + per-user 透传工具(带 X-On-Behalf-Of);用完 close。
  const tOpen0 = Date.now();
  const session = await mcp.openSession(allowServerIds ?? mcp.serverIds(), senderId, serviceToken);
  const openMs = Date.now() - tOpen0;
  let llmMs = 0;
  let toolMs = 0;
  let rounds = 0;
  let nToolCalls = 0;
  try {
    const mcpTools = session.tools;
    const byName = new Map(mcpTools.map((t) => [t.name, t]));

    // 喂给 LLM 的工具集 = MCP 工具 +(可选)合成 web_search。合成工具不在 byName 里,分发时单独拦。
    const tools: ToolDef[] = [...mcpTools];
    if (webSearchOn) {
      tools.push({
        name: WEB_SEARCH_TOOL,
        description: "联网搜索",
        parameters: {
          type: "object",
          properties: { query: { type: "string", description: "搜索关键词" } },
          required: ["query"],
        },
        serverId: "",
      });
    }

    const safe = (text: string) => applyContentSafety(text, settings.content_safety_keywords);

    const messages: LlmMessage[] = [
      { role: "system", content: buildSystem(group, tools, settings) },
      { role: "user", content: userText },
    ];

    for (let round = 0; round < maxRounds; round++) {
      rounds++;
      const tL = Date.now();
      const { text, toolCalls } = await chat(messages, tools.length > 0 ? tools : undefined);
      llmMs += Date.now() - tL;

      if (!toolCalls || toolCalls.length === 0) {
        return safe(text?.trim() || "(没有可回复的内容)");
      }

      const calls = toolCalls as OpenAiToolCall[];
      // 回灌 assistant 的工具调用记录,保证下一轮上下文里 tool 消息能对上 id。
      messages.push({ role: "assistant", content: text ?? "", tool_calls: calls });

      for (const call of calls) {
        let resultText: string;
        let args: Record<string, unknown> = {};
        try {
          args = call.function.arguments ? JSON.parse(call.function.arguments) : {};
        } catch {
          args = {};
        }

        if (call.function.name === WEB_SEARCH_TOOL) {
          const query = typeof args.query === "string" ? args.query : "";
          if (!webSearchOn) {
            resultText = "联网搜索未启用";
          } else {
            try {
              resultText = await withTimeout(
                webSearch(query, settings.web_search_key),
                settings.tool_call_timeout_ms,
                "联网搜索",
              );
            } catch (err) {
              resultText = `联网搜索失败: ${err instanceof Error ? err.message : String(err)}`;
            }
          }
        } else {
          const tool = byName.get(call.function.name);
          if (!tool) {
            resultText = `工具 ${call.function.name} 不存在或未授权`;
          } else {
            try {
              const tT = Date.now();
              resultText = stringifyToolResult(
                await withTimeout(session.call(tool, args), settings.tool_call_timeout_ms, "工具调用"),
              );
              toolMs += Date.now() - tT;
              nToolCalls++;
            } catch (err) {
              resultText = `工具调用失败: ${err instanceof Error ? err.message : String(err)}`;
            }
          }
        }

        messages.push({
          role: "tool",
          tool_call_id: call.id,
          name: call.function.name,
          content: resultText,
        });
      }
    }

    // 轮次用尽仍未收敛:逼模型基于已有工具结果直接作答(不再给 tools)。
    const tF = Date.now();
    const { text } = await chat([
      ...messages,
      { role: "user", content: "请基于以上工具返回的数据直接给出最终回答,不要再调用工具。" },
    ]);
    llmMs += Date.now() - tF;
    return safe(text?.trim() || "(查询轮次过多,未能得到结果)");
  } finally {
    console.log(
      `[wecom-bot] Agent内部 openSession=${openMs}ms LLM=${llmMs}ms(${rounds}轮) ERP工具=${toolMs}ms(${nToolCalls}次)`,
    );
    await session.close();
  }
}
