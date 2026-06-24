import postgres from "postgres";

/**
 * @platform/sdk —— 业务模块的端口层。
 * 两类能力：
 *  1) 契约/端口抽象（auth / rbac / events / file / api）：统一身份模型与注入式能力端口；
 *  2) 平台数据/事件直连（sql / publishEvent）：模块在自己的 schema 下读写、向 outbox 发事件。
 * 模块只依赖本 SDK 与 @platform/contracts，不直接耦合 BFF 内部（隔离铁律）。
 */
export * from "./auth.js";
export * from "./rbac.js";
export * from "./events.js";
export * from "./file.js";
export * from "./api.js";

import type { AuthContext } from "./auth.js";
import type { RbacPort } from "./rbac.js";
import type { EventPublisher } from "./events.js";
import type { FilePort } from "./file.js";

/** 平台宿主注入给模块的能力端口集合。 */
export interface PlatformPorts {
  rbac: RbacPort;
  events: EventPublisher;
  file: FilePort;
}

/** 平台库连接（懒连接，与 BFF 共用同一 DATABASE_URL）。模块在自己的 schema 下读写。 */
export const sql = postgres(
  process.env.DATABASE_URL ?? "postgres://erp:change_me_strong@localhost:5433/erp_platform",
  { onnotice: () => {} },
);

/**
 * 发布领域事件：写 platform_core.outbox（与业务写同库，可同事务），由 BFF 的 relay 异步投递 NATS。
 * subject 形如 "pms.project.created"。
 */
export async function publishEvent(subject: string, payload: unknown): Promise<void> {
  await sql`
    insert into platform_core.outbox (subject, payload)
    values (${subject}, ${sql.json(payload as Parameters<typeof sql.json>[0])})
  `;
}

/**
 * 站内/外通知端口。模块发通知统一走这里，不直接写 platform_core.notification
 * （隔离铁律：模块不碰底座表）。channel 默认站内信。
 */
export async function notify(input: {
  recipient: string; // logto_id
  title: string;
  body?: string;
  channel?: string; // 'inbox'(默认) | 'wecom' | 'email' ...
}): Promise<void> {
  await sql`
    insert into platform_core.notification (channel, recipient, title, body)
    values (${input.channel ?? "inbox"}, ${input.recipient}, ${input.title}, ${input.body ?? null})
  `;
}

/**
 * 取调用方租户 id（多租户行级隔离的统一入口）；未携带时落 'default'。
 * 模块统一用它拼 `tenant_id = ${tenantOf(ctx)}`，取代各模块自定义的 tid/tenantOf，避免实现漂移。
 */
export function tenantOf(ctx: Pick<AuthContext, "tenantId">): string {
  return ctx.tenantId ?? "default";
}

/** 事务上下文：业务写与事件发布在同一事务里（outbox 原子保证）。 */
export interface TxContext {
  /** 事务内的 sql（与 publish 同事务，一起提交/回滚）。 */
  sql: typeof sql;
  /** 在同一事务里发事件（写 outbox），与业务写一起提交或回滚。 */
  publish: (subject: string, payload: unknown) => Promise<void>;
}

/**
 * 在一个数据库事务里执行「业务写 + 事件发布」，保证两者原子提交（outbox 模式的核心）。
 * 用法：
 *   await withTx(async ({ sql, publish }) => {
 *     await sql`insert into pms.project ...`;
 *     await publish("pms.project.created", { projectId });
 *   });
 * 任一步抛错则整体回滚，不会出现「业务写成功但事件丢失」。
 */
export async function withTx<T>(fn: (tx: TxContext) => Promise<T>): Promise<T> {
  return sql.begin(async (txSql) => {
    const tx: TxContext = {
      sql: txSql as unknown as typeof sql,
      publish: async (subject, payload) => {
        await txSql`
          insert into platform_core.outbox (subject, payload)
          values (${subject}, ${txSql.json(payload as Parameters<typeof sql.json>[0])})
        `;
      },
    };
    return fn(tx);
  }) as Promise<T>;
}

/** 解析后的数据范围：模块据此在自己上下文里拼 WHERE（postgres.js 片段须在调用方同编译单元构建才能组合）。 */
export interface ResolvedScope {
  /** all / self / dept / dept_and_child / custom */
  scope: string;
  subjectId: string;
  /** dept / dept_and_child：用户自身部门集（primary_dept + depts） */
  depts: string[];
  /** dept_and_child：子部门 LIKE 模式（`<dept>/%`） */
  childPatterns: string[];
  /** custom：角色自定义部门集（role_dept） */
  customDepts: string[];
}

/**
 * 解析当前主体的数据范围与可见部门集合。平台代查 app_user（自身部门）/ role_dept（角色自定义部门）。
 *
 * 为什么不直接返回 SQL 片段：postgres.js 的片段只能在“构建它的同一编译单元”里组合，跨包返回会失效。
 * 所以由 SDK 解析“集合”，模块在自己的 sql 上下文里拼 WHERE。标准写法（模块内，用模块自己 import 的 sql）：
 *
 *   const s = await resolveDataScope(ctx);
 *   const where =
 *     s.scope === "all"            ? sql``
 *   : s.scope === "self"           ? sql`and created_by = ${s.subjectId}`
 *   : s.scope === "dept"           ? sql`and dept_path = any(${s.depts})`
 *   : s.scope === "dept_and_child" ? sql`and (dept_path = any(${s.depts}) or dept_path like any(${s.childPatterns}))`
 *   : s.scope === "custom"         ? sql`and dept_path = any(${s.customDepts})`
 *   :                                sql`and false`; // 安全默认：未知范围不可见
 *   const rows = await sql`select * from pms.project where 1=1 ${where}`;
 */
export async function resolveDataScope(
  ctx: Pick<AuthContext, "subjectId" | "roles" | "dataScope">,
): Promise<ResolvedScope> {
  const scope = (ctx.dataScope as string) ?? "self";
  const out: ResolvedScope = {
    scope,
    subjectId: ctx.subjectId,
    depts: [],
    childPatterns: [],
    customDepts: [],
  };

  if (scope === "dept" || scope === "dept_and_child") {
    const [u] = await sql<{ primary_dept: string | null; depts: unknown }[]>`
      select primary_dept, depts from platform_core.app_user where logto_id = ${ctx.subjectId}
    `;
    out.depts = [
      ...new Set(
        [
          u?.primary_dept,
          ...(Array.isArray(u?.depts) ? (u.depts as string[]) : []),
        ].filter((d): d is string => !!d),
      ),
    ];
    out.childPatterns = out.depts.map((d) => `${d}/%`);
  }

  if (scope === "custom") {
    const roles = ctx.roles ?? [];
    if (roles.length > 0) {
      const rows = await sql<{ dept_path: string }[]>`
        select distinct rd.dept_path from platform_core.role_dept rd
        join platform_core.role r on r.id = rd.role_id
        where r.key = any(${roles})
      `;
      out.customDepts = rows.map((r) => r.dept_path);
    }
  }

  return out;
}
