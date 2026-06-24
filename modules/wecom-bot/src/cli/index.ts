/**
 * CLI 面(脚本 / 运维 / Agent-in-shell)。薄适配器:注册到平台 CLI(以 service 身份执行)。
 * 每项 { command, capability, run };command 须与 manifest.cliCommands[].command 一致,run 转发到同源 core。
 */
import { core, type AuthContext } from "../core/index.js";

export const cliCommands = [
  {
    command: "wecom-bot groups",
    capability: "listGroups",
    run: (ctx: AuthContext, args: { keyword?: string }) => core.listGroups(ctx, args),
  },
  {
    command: "wecom-bot group-set",
    capability: "upsertGroup",
    run: (ctx: AuthContext, args: { id: string; name: string }) => core.upsertGroup(ctx, args),
  },
  {
    command: "wecom-bot mcp",
    capability: "listMcp",
    run: (ctx: AuthContext, args: { keyword?: string }) => core.listMcp(ctx, args),
  },
  {
    command: "wecom-bot report",
    capability: "generateReport",
    run: (ctx: AuthContext, args: { groupId: string; day?: string }) => core.generateReport(ctx, args),
  },
  {
    command: "wecom-bot run-summaries",
    capability: "runDailySummaries",
    run: (ctx: AuthContext, args: unknown) => core.runDailySummaries(ctx, args),
  },
];
