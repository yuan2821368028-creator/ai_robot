/**
 * MCP 连接管理器。基于 @modelcontextprotocol/sdk:按 transport(sse/stdio/http)连各 MCP server,
 * 聚合工具目录,按群授权白名单过滤,并把工具名路由回对应 server 执行调用。
 * 实现 agent 负责:连接生命周期、工具名加前缀避免冲突(serverId__tool)、inputSchema→ToolDef.parameters。
 */
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { SSEClientTransport } from "@modelcontextprotocol/sdk/client/sse.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { McpServer, ToolDef } from "../types.js";

/** 工具名分隔符:`<serverId>__<toolName>`,保证跨 server 全局唯一。 */
const SEP = "__";

interface Connection {
  client: Client;
  tools: ToolDef[];
}

/** 单条消息的工具会话:静态授权工具 + per-user 透传工具(带 X-On-Behalf-Of)。用完必须 close。 */
export interface ToolSession {
  tools: ToolDef[];
  call(tool: ToolDef, args: Record<string, unknown>): Promise<unknown>;
  close(): Promise<void>;
}

function buildTransport(server: McpServer, extraHeaders?: Record<string, string>): Transport {
  const auth = server.auth?.trim();
  const headers: Record<string, string> = {
    ...(auth ? { authorization: `Bearer ${auth}` } : {}),
    ...(extraHeaders ?? {}),
  };
  const hasHeaders = Object.keys(headers).length > 0;

  if (server.transport === "stdio") {
    // stdio: url 为命令行(`cmd arg1 arg2`),auth 注入子进程 MCP_AUTH 环境变量(extraHeaders 对 stdio 无意义)。
    const parts = (server.url ?? "").trim().split(/\s+/).filter(Boolean);
    const [command, ...args] = parts;
    if (!command) throw new Error(`mcp ${server.id}: stdio transport missing command (url)`);
    return new StdioClientTransport({
      command,
      args,
      env: auth ? { MCP_AUTH: auth } : undefined,
    });
  }

  const url = server.url?.trim();
  if (!url) throw new Error(`mcp ${server.id}: ${server.transport} transport missing url`);

  if (server.transport === "sse") {
    // fetch 注入 auth + 额外头(如 X-On-Behalf-Of)到 SSE 初始 GET 流与后续 POST 的所有请求。
    return new SSEClientTransport(new URL(url), {
      requestInit: hasHeaders ? { headers } : undefined,
      fetch: hasHeaders
        ? (input, init) =>
            fetch(input, { ...init, headers: { ...init?.headers, ...headers } })
        : undefined,
    });
  }

  // http = Streamable HTTP
  return new StreamableHTTPClientTransport(new URL(url), {
    requestInit: hasHeaders ? { headers } : undefined,
  });
}

export class McpManager {
  private conns = new Map<string, Connection>();
  /** 身份透传 server 不在启动时静态连;存配置,按每条消息 per-user 连(见 openSession)。 */
  private passthrough = new Map<string, McpServer>();

  /**
   * 连接一批 MCP server。非透传的静态连接并缓存工具;透传的只存配置,按消息 per-user 连。
   * @param servers 已启用的 MCP server 配置
   */
  async connect(servers: McpServer[]): Promise<void> {
    for (const s of servers) {
      if (s.identityPassthrough) this.passthrough.set(s.id, s);
    }
    await Promise.all(
      servers
        .filter((s) => s.enabled && !s.identityPassthrough && !this.conns.has(s.id))
        .map(async (server) => {
          const client = new Client({ name: `wecom-bot/${server.id}`, version: "0.1.0" });
          await client.connect(buildTransport(server));
          const { tools } = await client.listTools();
          const defs: ToolDef[] = tools.map((t) => ({
            name: `${server.id}${SEP}${t.name}`,
            description: t.description,
            parameters: t.inputSchema as Record<string, unknown>,
            serverId: server.id,
          }));
          this.conns.set(server.id, { client, tools: defs });
        }),
    );
  }

  /** 当前已连接的 server id 集合(= 本次 run 的授权范围,由调用方按群白名单连接决定)。 */
  serverIds(): string[] {
    return [...this.conns.keys()];
  }

  /**
   * 列出指定 server 集合(某群授权白名单)的全部工具,映射为 LLM 可用的 ToolDef。
   * @param serverIds 群授权的 MCP server id 列表
   */
  listTools(serverIds: string[]): ToolDef[] {
    const allow = new Set(serverIds);
    const out: ToolDef[] = [];
    for (const [id, conn] of this.conns) {
      if (allow.has(id)) out.push(...conn.tools);
    }
    return out;
  }

  /**
   * 调用某工具。tool 为 listTools 返回的 ToolDef(含 serverId),据此路由到对应 server。
   * @param tool 要调用的工具
   * @param args 调用入参(对应 tool.parameters)
   * @returns MCP 工具返回内容
   */
  async call(tool: ToolDef, args: Record<string, unknown>): Promise<unknown> {
    const conn = this.conns.get(tool.serverId);
    if (!conn) throw new Error(`mcp call: server ${tool.serverId} not connected`);
    // ToolDef.name 带 serverId 前缀,调用时剥掉拿回 MCP 原始工具名。
    const realName = tool.name.startsWith(`${tool.serverId}${SEP}`)
      ? tool.name.slice(tool.serverId.length + SEP.length)
      : tool.name;
    return conn.client.callTool({ name: realName, arguments: args });
  }

  /**
   * 为单条消息开工具会话:合并"静态授权工具"与"per-user 透传工具"。
   * 透传 server 按 senderId 临时建连接并带 X-On-Behalf-Of 头(以发起人身份调用),会话结束 close。
   * @param allowServerIds 本群授权的 server id 白名单
   * @param senderId 发起人 id(透传给对端做 on-behalf-of;空则不带该头)
   */
  async openSession(allowServerIds: string[], senderId: string, serviceToken = ""): Promise<ToolSession> {
    const allow = new Set(allowServerIds);
    const staticTools = this.listTools(allowServerIds);

    const transient = new Map<string, Connection>();
    const passthroughTools: ToolDef[] = [];
    await Promise.all(
      [...this.passthrough.values()]
        .filter((s) => s.enabled && allow.has(s.id))
        .map(async (server) => {
          try {
            const client = new Client({ name: `wecom-bot/${server.id}`, version: "0.1.0" });
            const extra: Record<string, string> = {};
            if (senderId) extra["X-On-Behalf-Of"] = senderId;
            // 服务 token 覆盖 server.auth 静态值(M2M client_credentials,自动刷新)
            if (serviceToken) extra.authorization = `Bearer ${serviceToken}`;
            await client.connect(
              buildTransport(server, Object.keys(extra).length > 0 ? extra : undefined),
            );
            const { tools } = await client.listTools();
            const defs: ToolDef[] = tools.map((t) => ({
              name: `${server.id}${SEP}${t.name}`,
              description: t.description,
              parameters: t.inputSchema as Record<string, unknown>,
              serverId: server.id,
            }));
            transient.set(server.id, { client, tools: defs });
            passthroughTools.push(...defs);
          } catch (e) {
            console.error(
              `[wecom-bot] 透传 MCP ${server.id} 连接失败(senderId=${senderId}):`,
              (e as Error).message,
              "—— 若为 401,检查该 server 的 M2M 服务 token 是否过期/有效(TODO: 自动刷新)",
            );
          }
        }),
    );

    const manager = this;
    return {
      tools: [...staticTools, ...passthroughTools],
      async call(tool: ToolDef, args: Record<string, unknown>): Promise<unknown> {
        const t = transient.get(tool.serverId);
        if (!t) return manager.call(tool, args);
        const realName = tool.name.startsWith(`${tool.serverId}${SEP}`)
          ? tool.name.slice(tool.serverId.length + SEP.length)
          : tool.name;
        return t.client.callTool({ name: realName, arguments: args });
      },
      async close(): Promise<void> {
        await Promise.all(
          [...transient.values()].map((c) => c.client.close().catch(() => undefined)),
        );
      },
    };
  }

  /** 关闭所有连接(可选,供宿主进程退出时调用)。 */
  async close(): Promise<void> {
    await Promise.all([...this.conns.values()].map((c) => c.client.close()));
    this.conns.clear();
  }
}
