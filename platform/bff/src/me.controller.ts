import { Controller, Get } from "@nestjs/common";
import { getDataScope, type DataScope } from "@platform/authz";
import { CurrentPrincipal } from "./auth/principal.decorator.js";
import type { Principal } from "./auth/token.js";
import { loadManifests } from "./modules/registry.js";
import { EnforcerService } from "./authz/enforcer.service.js";
import { PLATFORM_PERMISSION_CATALOG, type PermNode } from "./admin/permission-catalog.js";
import { sql } from "./db/pg.js";

/** 收集权限目录中的所有叶子 perm（按钮）。 */
function collectCatalogPerms(nodes: PermNode[], out: string[] = []): string[] {
  for (const n of nodes) {
    if (n.perm) out.push(n.perm);
    if (n.children) collectCatalogPerms(n.children, out);
  }
  return out;
}

/** 解析主体角色：token 自带优先；否则按 logto_id(=sub) 从 user_role 查（真实 Logto token 不带 roles）。 */
async function resolveRoles(p: Principal): Promise<string[]> {
  if (p.roles.length) return p.roles;
  const rows = await sql<{ role_key: string }[]>`
    select role_key from platform_core.user_role where logto_id = ${p.sub}
  `;
  return rows.map((r) => r.role_key);
}

@Controller("me")
export class MeController {
  constructor(private readonly enforcerService: EnforcerService) {}

  /** 当前调用方（人/Agent/脚本统一身份模型）。姓名/部门按 logto_id 从平台用户目录补全。 */
  @Get()
  async me(@CurrentPrincipal() p: Principal) {
    const [profile] = await sql<{ name: string; email: string; primary_dept: string }[]>`
      select name, email, primary_dept from platform_core.app_user where logto_id = ${p.sub}
    `;
    return {
      id: p.sub,
      name: p.name ?? profile?.name ?? p.sub,
      email: profile?.email,
      department: profile?.primary_dept,
      roles: await resolveRoles(p),
      tenantId: p.tenantId ?? "default",
      serviceAccount: p.serviceAccount,
    };
  }

  /** 当前用户被允许的权限 key + 数据范围（前端菜单/按钮单一数据源；策略来自角色管理实时生效） */
  @Get("permissions")
  async permissions(@CurrentPrincipal() p: Principal) {
    const dom = p.tenantId ?? "default";
    const e = await this.enforcerService.getEnforcer();
    const roles = await resolveRoles(p);
    // 每次按"当前 user_role"重置该用户在常驻 enforcer 里的 grouping(先清后建)。
    // 常驻 enforcer 的 grouping 只加不删会导致降权/改角色不生效(旧角色残留);这里做幂等对齐。
    await e.removeFilteredGroupingPolicy(0, p.sub);
    for (const r of roles) {
      await e.addGroupingPolicy(p.sub, r, dom);
    }
    const manifests = await loadManifests();
    const allowed: string[] = [];
    const scopes: Record<string, DataScope> = {};
    for (const m of manifests) {
      for (const perm of m.permissions ?? []) {
        for (const act of perm.actions) {
          const scope = await getDataScope(e, p.sub, dom, perm.resource, act);
          if (scope) {
            const key = `${perm.resource}:${act}`;
            allowed.push(key);
            scopes[key] = scope;
          }
        }
      }
    }
    // 平台原生权限（system:* / platform:* / monitor:*）不在模块 manifest 里，
    // 需另行按 enforcer 判定后下发，否则前端无法按角色门控平台菜单。
    for (const permKey of collectCatalogPerms(PLATFORM_PERMISSION_CATALOG)) {
      const idx = permKey.lastIndexOf(":");
      const resource = permKey.slice(0, idx);
      const action = permKey.slice(idx + 1);
      const scope = await getDataScope(e, p.sub, dom, resource, action);
      if (scope) {
        allowed.push(permKey);
        scopes[permKey] = scope;
      }
    }
    return { subject: p.sub, roles, permissions: allowed, scopes };
  }
}
