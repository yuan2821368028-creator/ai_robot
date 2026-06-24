import { newEnforcer, newModelFromString, StringAdapter, type Enforcer } from "casbin";
import type { ModuleManifest } from "@platform/contracts";

/**
 * 集中授权（node-casbin）。RBAC with domains/tenants + 数据级（行级）范围。
 * - 权限"资源/操作"由各模块 manifest 声明；本层负责注册与判定。
 * - 数据范围（dataScope）作为策略第 5 列：策略命中后返回该主体在此权限上的数据可见范围，
 *   业务模块据此在查询层注入 WHERE（self / department / tenant / all）。
 */

/**
 * 数据范围（对齐 RuoYi）：
 *   all            全部数据
 *   dept_and_child 本部门及以下
 *   dept           本部门
 *   custom         自定义（角色↔部门集合 role_dept）
 *   self           仅本人
 * 宽窄排序用于多角色取最宽（custom 视为部门级）。
 */
export type DataScope = "all" | "custom" | "dept" | "dept_and_child" | "self";
const SCOPE_RANK: Record<DataScope, number> = {
  all: 4,
  dept_and_child: 3,
  dept: 2,
  custom: 2,
  self: 0,
};

export const MODEL = `
[request_definition]
r = sub, dom, obj, act
[policy_definition]
p = sub, dom, obj, act, scope
[role_definition]
g = _, _, _
[policy_effect]
e = some(where (p.eft == allow))
[matchers]
m = g(r.sub, p.sub, r.dom) && (r.dom == p.dom || p.dom == "*") && keyMatch2(r.obj, p.obj) && (r.act == p.act || p.act == "*")
`;

/** 角色 → 数据范围 的种子映射。真实绑定来自配置中心/Logto 角色；此处给出可演示的默认。 */
export const SEED_ROLE_SCOPES: Record<string, DataScope> = {
  admin: "all",
  "tenant-admin": "all",
  "dept-manager": "dept_and_child",
  staff: "self",
};

/**
 * 由模块 manifest 生成种子策略：每个种子角色对每条权限授予其数据范围。
 * admin 额外获得全局通配（`*,*,*`）。真实角色策略由控制台/配置中心覆盖。
 */
export function buildSeedPolicy(
  manifests: ModuleManifest[],
  roleScopes: Record<string, DataScope> = SEED_ROLE_SCOPES,
): string {
  const lines: string[] = [`p, admin, *, *, *, all`];
  for (const [role, scope] of Object.entries(roleScopes)) {
    for (const m of manifests) {
      for (const perm of m.permissions ?? []) {
        for (const act of perm.actions) {
          // 数据范围为角色级（对齐 RuoYi）：角色的 data_scope 直接作为策略 scope 列
          lines.push(`p, ${role}, *, ${perm.resource}, ${act}, ${scope}`);
        }
      }
    }
  }
  return lines.join("\n") + "\n";
}

/** 兼容旧名：仅 admin 的种子策略。 */
export function buildAdminPolicy(manifests: ModuleManifest[]): string {
  return buildSeedPolicy(manifests, { admin: "all" });
}

export async function createEnforcer(policyCsv = `p, admin, *, *, *, all\n`): Promise<Enforcer> {
  const model = newModelFromString(MODEL);
  const adapter = new StringAdapter(policyCsv);
  return newEnforcer(model, adapter);
}

/** 判定：主体 sub 在租户 dom 下，对资源 obj 是否可执行 act。obj 形如 "demo:item"。 */
export async function can(
  enforcer: Enforcer,
  sub: string,
  dom: string,
  obj: string,
  act: string,
): Promise<boolean> {
  return enforcer.enforce(sub, dom, obj, act);
}

/**
 * 判定并返回数据范围：允许时返回命中策略的 scope（默认 all），不允许返回 null。
 */
export async function getDataScope(
  enforcer: Enforcer,
  sub: string,
  dom: string,
  obj: string,
  act: string,
): Promise<DataScope | null> {
  const [allowed, matched] = await enforcer.enforceEx(sub, dom, obj, act);
  if (!allowed) return null;
  const scope = matched?.[4] as DataScope | undefined;
  return scope && scope in SCOPE_RANK ? scope : "all";
}
