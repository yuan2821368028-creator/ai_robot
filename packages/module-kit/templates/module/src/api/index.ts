/**
 * API 面（人 / 前端）。薄适配器：由平台 BFF 挂载。
 * 适配层职责：解析当前用户 → 经 Casbin 校验 capability.requires → 调 core → 写审计。
 */
import { core, type AuthContext } from "../core/index.js";

export const apiRoutes = [
  {
    method: "GET" as const,
    path: "/__MODULE_ID__/items",
    capability: "listItems",
    handler: (ctx: AuthContext, query: { keyword?: string }) => core.listItems(ctx, query),
  },
  {
    method: "POST" as const,
    path: "/__MODULE_ID__/items",
    capability: "createItem",
    handler: (ctx: AuthContext, body: { name: string }) => core.createItem(ctx, body),
  },
];
