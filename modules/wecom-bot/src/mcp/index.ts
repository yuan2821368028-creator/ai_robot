/**
 * MCP 面(AI Agent)。薄适配器:被统一 AI 网关聚合成工具目录。与 API/CLI 同源、同一 RBAC。
 * 每项 { name, capability, run };name 须与 manifest.mcpTools[].name 一致,run 转发到同源 core。
 */
import { core, type AuthContext } from "../core/index.js";

export const mcpTools = [
  {
    name: "wecom-bot.listGroups",
    capability: "listGroups",
    run: (ctx: AuthContext, input: { keyword?: string }) => core.listGroups(ctx, input),
  },
  {
    name: "wecom-bot.upsertGroup",
    capability: "upsertGroup",
    run: (ctx: AuthContext, input: { id: string; name?: string }) => core.upsertGroup(ctx, input),
  },
  {
    name: "wecom-bot.listMcp",
    capability: "listMcp",
    run: (ctx: AuthContext, input: { keyword?: string }) => core.listMcp(ctx, input),
  },
  {
    name: "wecom-bot.setGroupMcp",
    capability: "setGroupMcp",
    run: (ctx: AuthContext, input: { groupId: string; mcpServers: string[] }) => core.setGroupMcp(ctx, input),
  },
  {
    name: "wecom-bot.generateReport",
    capability: "generateReport",
    run: (ctx: AuthContext, input: { groupId: string; day?: string }) => core.generateReport(ctx, input),
  },
  {
    name: "wecom-bot.listFeedback",
    capability: "listFeedback",
    run: (ctx: AuthContext, input: { groupId?: string; type?: "bug" | "suggestion"; limit?: number }) =>
      core.listFeedback(ctx, input),
  },
];
