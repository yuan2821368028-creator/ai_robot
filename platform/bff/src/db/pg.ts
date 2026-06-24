import postgres from "postgres";

/** 平台库连接（懒连接）。各共享服务共用；模块业务库由模块自管。 */
export const sql = postgres(process.env.DATABASE_URL ?? "postgres://erp:change_me_strong@localhost:5433/erp_platform", {
  onnotice: () => {},
});

/** JSONB 入参的类型友好封装：postgres.js 的 sql.json 形参类型较窄，统一在此收口。 */
export const jsonb = (v: unknown) => sql.json(v as Parameters<typeof sql.json>[0]);
