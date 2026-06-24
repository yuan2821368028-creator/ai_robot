/**
 * CLI 面（脚本 / 运维 / Agent-in-shell）。薄适配器：注册到平台 CLI 入口 `erp __MODULE_ID__ <verb>`。
 * 同源 core、同一 RBAC（以 service 身份执行）。
 */
import { core, type AuthContext } from "../core/index.js";

export const cliCommands = [
  {
    command: "__MODULE_ID__ list",
    capability: "listItems",
    run: (ctx: AuthContext, args: { keyword?: string }) => core.listItems(ctx, args),
  },
  {
    command: "__MODULE_ID__ create",
    capability: "createItem",
    run: (ctx: AuthContext, args: { name: string }) => core.createItem(ctx, { name: args.name }),
  },
];
