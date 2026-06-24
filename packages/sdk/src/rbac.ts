/**
 * sdk-rbac：模块侧的权限校验门面。
 * 真实判定由平台注入的 RbacPort（实现在 @platform/authz 的 Casbin enforcer）完成，
 * SDK 只定义端口与便捷断言，避免模块直接耦合具体 enforcer。
 */
import type { DataScope } from "@platform/authz";
import type { AuthContext } from "./auth.js";

export type { DataScope };

export interface RbacDecision {
  allowed: boolean;
  /** 命中后返回该主体在此权限上的数据可见范围，模块据此注入查询 WHERE。 */
  scope?: DataScope;
}

/** 由平台宿主注入的权限端口（domain=tenantId，obj=resource，act=action）。 */
export interface RbacPort {
  check(input: {
    ctx: AuthContext;
    resource: string;
    action: string;
  }): Promise<RbacDecision>;
}

/** capability.requires 形如 "demo:item:read" → { resource:"demo:item", action:"read" } */
export function splitPermission(requires: string): {
  resource: string;
  action: string;
} {
  const i = requires.lastIndexOf(":");
  if (i <= 0) return { resource: requires, action: "*" };
  return { resource: requires.slice(0, i), action: requires.slice(i + 1) };
}

export async function can(
  rbac: RbacPort,
  ctx: AuthContext,
  requires: string,
): Promise<RbacDecision> {
  const { resource, action } = splitPermission(requires);
  return rbac.check({ ctx, resource, action });
}

export class ForbiddenError extends Error {
  constructor(requires: string) {
    super(`缺少权限：${requires}`);
    this.name = "ForbiddenError";
  }
}

/** 断言主体拥有 capability 所需权限，返回数据范围；不足则抛 ForbiddenError。 */
export async function requireCapability(
  rbac: RbacPort,
  ctx: AuthContext,
  requires: string,
): Promise<DataScope | undefined> {
  const d = await can(rbac, ctx, requires);
  if (!d.allowed) throw new ForbiddenError(requires);
  return d.scope;
}
