/**
 * sdk-auth：模块统一的调用方身份模型。
 * 人 / Agent(service account) / 脚本 收敛为一个 AuthContext，模块核心逻辑只认它。
 */

import type { DataScope } from "@platform/authz";

export type SubjectType = "user" | "agent" | "service";

export interface AuthContext {
  /** 调用主体唯一标识（人=用户ID/sub，机器=client_id） */
  subjectId: string;
  subjectType: SubjectType;
  roles: string[];
  tenantId?: string;
  departmentId?: string;
  /** 命中权限的数据范围，由平台模块宿主鉴权后注入；业务据此做行级过滤（ABAC）。 */
  dataScope?: DataScope;
}

/** 平台 BFF 的 Principal 形状（仅取 SDK 需要的字段，避免反向依赖 bff）。 */
export interface PrincipalLike {
  sub: string;
  roles: string[];
  tenantId?: string;
  serviceAccount?: boolean;
  departmentId?: string;
}

/** 把平台鉴权得到的 Principal 适配成模块用的 AuthContext。 */
export function fromPrincipal(p: PrincipalLike): AuthContext {
  return {
    subjectId: p.sub,
    subjectType: p.serviceAccount ? "service" : "user",
    roles: p.roles ?? [],
    tenantId: p.tenantId,
    departmentId: p.departmentId,
  };
}

export const isServiceAccount = (ctx: AuthContext) =>
  ctx.subjectType === "service" || ctx.subjectType === "agent";
