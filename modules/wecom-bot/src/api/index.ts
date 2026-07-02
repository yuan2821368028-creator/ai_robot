/**
 * API 面(人 / 前端)。薄适配器:平台 BFF 挂载时统一做 身份解析 → Casbin(capability.requires)→ 调 core → 审计 → 信封。
 * 模块只声明 { method, path, capability, handler }。path 不含 /api 前缀(平台自动加)→ 实际为 /api/wb/...。
 * handler 签名 (ctx, input, params?) => core.xxx(...):GET 取 query,其余取 body;:id 等路径参数走第三参 params。
 * 注意:SDK 的 handler 类型只声明 (ctx, input) 两参,故第三参 params 须标可选(params?),否则函数 arity 与契约不符。
 * 运行时平台宿主一定会传 req.params,可安全 params!. 取用。
 */
import { defineApiRoutes } from "@platform/sdk";
import { core } from "../core/index.js";

export const apiRoutes = defineApiRoutes([
  // ---- 群管理 ----
  { method: "GET", path: "/wb/groups", capability: "listGroups", handler: (ctx, q: { keyword?: string }) => core.listGroups(ctx, q) },
  { method: "POST", path: "/wb/groups", capability: "upsertGroup", aiWrite: true, handler: (ctx, body: { id: string; name?: string }) => core.upsertGroup(ctx, body) },
  { method: "PUT", path: "/wb/groups/:id", capability: "upsertGroup", handler: (ctx, body: Record<string, unknown>, params?: Record<string, string>) => core.upsertGroup(ctx, { ...body, id: params!.id! }) },
  { method: "DELETE", path: "/wb/groups/:id", capability: "deleteGroup", handler: (ctx, _body: unknown, params?: Record<string, string>) => core.deleteGroup(ctx, { id: params!.id! }) },

  // ---- MCP server 注册表 ----
  { method: "GET", path: "/wb/mcp", capability: "listMcp", handler: (ctx, q: { keyword?: string }) => core.listMcp(ctx, q) },
  { method: "POST", path: "/wb/mcp", capability: "upsertMcp", handler: (ctx, body: { id: string }) => core.upsertMcp(ctx, body) },
  { method: "PUT", path: "/wb/mcp/:id", capability: "upsertMcp", handler: (ctx, body: Record<string, unknown>, params?: Record<string, string>) => core.upsertMcp(ctx, { ...body, id: params!.id! }) },
  { method: "DELETE", path: "/wb/mcp/:id", capability: "deleteMcp", handler: (ctx, _body: unknown, params?: Record<string, string>) => core.deleteMcp(ctx, { id: params!.id! }) },

  // ---- 智能机器人(长连接,多实例) ----
  { method: "GET", path: "/wb/aibots", capability: "listAibots", handler: (ctx, q: { keyword?: string }) => core.listAibots(ctx, q) },
  { method: "POST", path: "/wb/aibots", capability: "upsertAibot", handler: (ctx, body: { id: string }) => core.upsertAibot(ctx, body) },
  { method: "PUT", path: "/wb/aibots/:id", capability: "upsertAibot", handler: (ctx, body: Record<string, unknown>, params?: Record<string, string>) => core.upsertAibot(ctx, { ...body, id: params!.id! }) },
  { method: "DELETE", path: "/wb/aibots/:id", capability: "deleteAibot", handler: (ctx, _body: unknown, params?: Record<string, string>) => core.deleteAibot(ctx, { id: params!.id! }) },

  // ---- 每群 MCP 授权 ----
  { method: "GET", path: "/wb/groups/:id/mcp", capability: "getGroupMcp", handler: (ctx, _q: unknown, params?: Record<string, string>) => core.getGroupMcp(ctx, { groupId: params!.id! }) },
  { method: "PUT", path: "/wb/groups/:id/mcp", capability: "setGroupMcp", handler: (ctx, body: { mcpServers: string[] }, params?: Record<string, string>) => core.setGroupMcp(ctx, { groupId: params!.id!, mcpServers: body.mcpServers ?? [] }) },

  // ---- 定时任务 ----
  { method: "GET", path: "/wb/tasks", capability: "listTasks", handler: (ctx, q: { groupId?: string }) => core.listTasks(ctx, q) },
  { method: "POST", path: "/wb/tasks", capability: "upsertTask", handler: (ctx, body: { id: string }) => core.upsertTask(ctx, body) },
  { method: "PUT", path: "/wb/tasks/:id", capability: "upsertTask", handler: (ctx, body: Record<string, unknown>, params?: Record<string, string>) => core.upsertTask(ctx, { ...body, id: params!.id! }) },
  { method: "DELETE", path: "/wb/tasks/:id", capability: "deleteTask", handler: (ctx, _body: unknown, params?: Record<string, string>) => core.deleteTask(ctx, { id: params!.id! }) },

  // ---- 群内反馈 ----
  { method: "GET", path: "/wb/feedback", capability: "listFeedback", handler: (ctx, q: { groupId?: string; type?: "bug" | "suggestion"; limit?: number }) => core.listFeedback(ctx, q) },
  { method: "GET", path: "/wb/feedback/:id/image", capability: "listFeedback", handler: (ctx, _q: unknown, params?: Record<string, string>) => core.getFeedbackImage(ctx, { id: params!.id! }) },
  { method: "POST", path: "/wb/feedback", capability: "submitFeedback", aiWrite: true, handler: (ctx, body: Parameters<typeof core.submitFeedback>[1]) => core.submitFeedback(ctx, body) },

  // ---- 即时日报 ----
  { method: "GET", path: "/wb/reports/:groupId", capability: "generateReport", handler: (ctx, q: { day?: string }, params?: Record<string, string>) => core.generateReport(ctx, { groupId: params!.groupId!, day: q.day }) },

  // ---- 模块运行设置 ----
  { method: "GET", path: "/wb/settings", capability: "getSettings", handler: (ctx) => core.getSettings(ctx) },
  { method: "PUT", path: "/wb/settings", capability: "updateSettings", handler: (ctx, body: Record<string, unknown>) => core.updateSettings(ctx, body) },
]);
