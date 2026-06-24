import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { sql } from "./pg.js";

/**
 * 业务模块迁移 runner：扫描 modules/<id>/db/migrations/*.sql，按文件名顺序逐个应用，
 * 已应用的记入 platform_core.module_migration（幂等）。平台核心表由 ensureCoreSchema 负责，此处只跑模块。
 *
 * 失败隔离：某模块迁移报错 → 该模块标记为 degraded（停其剩余迁移），但**不拖垮平台启动**，
 * 其它模块照常迁移。返回 degraded 模块 id 集合，宿主据此跳过挂载其 API/事件（避免暴露半迁移的模块）。
 */
const ROOT = resolve(import.meta.dirname, "../../../..");
const MODULES_DIR = join(ROOT, "modules");

export async function runModuleMigrations(): Promise<Set<string>> {
  const degraded = new Set<string>();
  await sql.unsafe(`
    create schema if not exists platform_core;
    create table if not exists platform_core.module_migration (
      module     text not null,
      filename   text not null,
      applied_at timestamptz not null default now(),
      primary key (module, filename)
    );
  `);

  if (!existsSync(MODULES_DIR)) return degraded;
  for (const d of readdirSync(MODULES_DIR)) {
    if (d.startsWith("_") || d.startsWith(".")) continue;
    const migDir = join(MODULES_DIR, d, "db", "migrations");
    if (!existsSync(migDir) || !statSync(migDir).isDirectory()) continue;
    // 跳过点文件(如 macOS tar 夹带的 AppleDouble `._*.sql`,内容是二进制 → 当 SQL 跑会 invalid message format 并误隔离整个模块)
    const files = readdirSync(migDir)
      .filter((f) => f.endsWith(".sql") && !f.startsWith("."))
      .sort();
    try {
      for (const f of files) {
        const [done] = await sql`
          select 1 from platform_core.module_migration where module = ${d} and filename = ${f}
        `;
        if (done) continue;
        await sql.unsafe(readFileSync(join(migDir, f), "utf8"));
        await sql`insert into platform_core.module_migration (module, filename) values (${d}, ${f})`;
        // eslint-disable-next-line no-console
        console.log(`[module-migrate] applied ${d}/${f}`);
      }
    } catch (e) {
      degraded.add(d);
      // eslint-disable-next-line no-console
      console.error(
        `[module-migrate] ❌ 模块 ${d} 迁移失败，已隔离（不挂载其 API/事件，其它模块不受影响）：`,
        (e as Error).message,
      );
    }
  }
  return degraded;
}
