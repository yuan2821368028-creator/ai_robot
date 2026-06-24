import { Injectable } from "@nestjs/common";
import { jsonb, sql } from "../db/pg.js";

export interface AuditEntry {
  actor: string;
  actorKind?: string;
  tenantId?: string;
  action: string;
  resource?: string;
  method?: string;
  path?: string;
  status?: number;
  meta?: unknown;
}

/** 平台审计日志：关键/写操作留痕，可查。 */
@Injectable()
export class AuditService {
  async log(e: AuditEntry): Promise<void> {
    await sql`
      insert into platform_core.audit_log (actor, actor_kind, tenant_id, action, resource, method, path, status, meta)
      values (${e.actor}, ${e.actorKind ?? "user"}, ${e.tenantId ?? "default"}, ${e.action},
              ${e.resource ?? null}, ${e.method ?? null}, ${e.path ?? null}, ${e.status ?? null},
              ${e.meta ? jsonb(e.meta) : null})
    `;
  }

  async list(opts: { q?: string; actor?: string; limit?: number; offset?: number }) {
    const limit = Math.min(opts.limit ?? 50, 200);
    const offset = opts.offset ?? 0;
    const q = opts.q?.trim();
    const qCond = q
      ? sql`and (action ilike ${"%" + q + "%"} or path ilike ${"%" + q + "%"} or actor ilike ${"%" + q + "%"})`
      : sql``;
    const actorCond = opts.actor ? sql`and actor = ${opts.actor}` : sql``;
    const items = await sql`
      select id, to_char(ts,'YYYY-MM-DD HH24:MI:SS') as ts, actor, actor_kind as "actorKind",
             tenant_id as "tenantId", action, resource, method, path, status
      from platform_core.audit_log
      where 1=1 ${qCond} ${actorCond}
      order by id desc limit ${limit} offset ${offset}
    `;
    const [totalRow] = await sql<{ total: number }[]>`
      select count(*)::int total from platform_core.audit_log where 1=1 ${qCond} ${actorCond}
    `;
    return { items, total: totalRow?.total ?? 0 };
  }
}
