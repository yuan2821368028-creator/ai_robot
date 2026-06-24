import { Injectable } from "@nestjs/common";
import { createEnforcer } from "@platform/authz";
import { sql } from "../db/pg.js";

// 经 @platform/authz 推导 Enforcer 类型，避免 bff 直接依赖 casbin（其仅为 authz 的依赖）。
type Enforcer = Awaited<ReturnType<typeof createEnforcer>>;

/**
 * 从平台库实时构建 Casbin 判定引擎：
 *   p 策略 ← role + role_permission（角色的 resource:action，按角色 data_scope 注入数据范围）
 *   admin 角色特例：全局通配 *,*,*。
 * 角色/权限变更后调用 rebuild() 失效缓存，下次判定即生效（闭环）。
 */
@Injectable()
export class EnforcerService {
  private cache: Promise<Enforcer> | null = null;

  getEnforcer(): Promise<Enforcer> {
    if (!this.cache) this.cache = this.build();
    return this.cache;
  }

  rebuild() {
    this.cache = null;
  }

  private async build(): Promise<Enforcer> {
    const roles = await sql<{ id: string; key: string; data_scope: string }[]>`
      select id, key, data_scope from platform_core.role where status = 'active'
    `;
    const perms = await sql<{ role_id: string; perm_key: string }[]>`
      select role_id, perm_key from platform_core.role_permission
    `;
    const byRole = new Map<string, string[]>();
    for (const p of perms) {
      if (!byRole.has(p.role_id)) byRole.set(p.role_id, []);
      byRole.get(p.role_id)!.push(p.perm_key);
    }

    const lines: string[] = ["p, admin, *, *, *, all"];
    for (const r of roles) {
      if (r.key === "admin") continue;
      for (const key of byRole.get(r.id) ?? []) {
        const i = key.lastIndexOf(":");
        if (i < 0) continue;
        const resource = key.slice(0, i);
        const action = key.slice(i + 1);
        lines.push(`p, ${r.key}, *, ${resource}, ${action}, ${r.data_scope}`);
      }
    }
    return createEnforcer(lines.join("\n") + "\n");
  }
}
