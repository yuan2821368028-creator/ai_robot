/**
 * MCP 面（AI Agent）。薄适配器：被统一 AI 网关聚合成工具目录。
 * 与 API/CLI 同源、同一 RBAC；read 工具 Agent 可自由调用，write 留痕，dangerous 需人确认。
 */
import { core, type AuthContext } from "../core/index.js";

export const mcpTools = [
  {
    name: "__MODULE_ID__.listItems",
    capability: "listItems",
    run: (ctx: AuthContext, input: { keyword?: string }) => core.listItems(ctx, input),
  },
  {
    name: "__MODULE_ID__.createItem",
    capability: "createItem",
    run: (ctx: AuthContext, input: { name: string }) => core.createItem(ctx, input),
  },
];
