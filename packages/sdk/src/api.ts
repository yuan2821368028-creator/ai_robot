/**
 * sdk-api：模块对外 API 面的声明形状。
 * 模块只声明 { method, path, capability, handler }，平台 BFF 挂载时统一做：
 * 解析 Principal → fromPrincipal → requireCapability(Casbin) → 调 handler → 写审计。
 */
import type { AuthContext } from "./auth.js";

export type HttpMethod = "DELETE" | "GET" | "PATCH" | "POST" | "PUT";

/** 输入校验器：zod schema（含 .parse）即满足；平台在调 handler 前校验，失败回 400。 */
export interface InputValidator<Input = any> {
  parse: (data: unknown) => Input;
}

export interface ModuleApiRoute<Input = any, Output = any> {
  method: HttpMethod;
  path: string;
  /** 对应 manifest.capabilities[].id；平台据其 requires 做 Casbin 校验 */
  capability: string;
  /** 可选输入校验（建议传对应 zod schema）；平台校验 query/body 后再调 handler。 */
  input?: InputValidator<Input>;
  /**
   * 标记此写路由（POST/PUT/PATCH）可由 AI 助手调用：AI 网关据此生成"无 execute"写工具，
   * 走 human-in-the-loop（门户弹确认卡片、用户确认后才落库）。仅低风险、需 input schema 的写应开启。
   */
  aiWrite?: boolean;
  handler: (ctx: AuthContext, input: Input) => Output | Promise<Output>;
}

/** 身份函数：仅用于获得字面量类型推断，让路由数组保持强类型。 */
export function defineApiRoutes<T extends readonly ModuleApiRoute[]>(
  routes: T,
): T {
  return routes;
}
