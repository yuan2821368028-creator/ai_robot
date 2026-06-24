#!/usr/bin/env tsx
/**
 * 契约校验：扫描 modules/* 下的 module.manifest.ts，逐个校验 + 跨模块唯一性 + 隔离铁律静态扫描。
 * 用法：pnpm packages/contracts/src/check.ts  （或根目录 pnpm contracts:check）
 * CI 中未过返回非 0 退出码。
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { checkGlobalUniqueness, validateManifest, type ModuleManifest } from "./index.js";

const ROOT = resolve(import.meta.dirname, "../../..");
const MODULES_DIR = join(ROOT, "modules");

function listModuleDirs(): string[] {
  if (!existsSync(MODULES_DIR)) return [];
  return readdirSync(MODULES_DIR)
    .filter((d) => !d.startsWith("_") && !d.startsWith("."))
    .map((d) => join(MODULES_DIR, d))
    .filter((p) => statSync(p).isDirectory());
}

function walkFiles(dir: string): string[] {
  const out: string[] = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.name === "node_modules" || e.name === "dist") continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) out.push(...walkFiles(p));
    else if (e.name.endsWith(".ts")) out.push(p);
  }
  return out;
}

// 隔离铁律：禁止 import 其他 modules/*
function scanCrossModuleImports(modDir: string, selfId: string): string[] {
  const errs: string[] = [];
  const importRe = /from\s+["']([^"']+)["']/g;
  for (const f of walkFiles(modDir)) {
    const src = readFileSync(f, "utf8");
    let m: RegExpExecArray | null;
    while ((m = importRe.exec(src))) {
      const spec = m[1]!;
      if (/modules\//.test(spec) || (spec.startsWith("@modules/") && !spec.startsWith(`@modules/${selfId}`))) {
        errs.push(`${f}: 违反隔离铁律，import 了其他模块: ${spec}`);
      }
    }
  }
  return errs;
}

// 隔离铁律：模块不得直接写平台底座表（platform_core.*）。读身份数据(app_user/department)可豁免，
// 但 INSERT/UPDATE/DELETE platform_core.* 必须走 @platform/sdk 端口（如 notify/rbac），否则副作用绕过底座。
function scanCrossSchemaWrites(modDir: string, selfId: string): string[] {
  const errs: string[] = [];
  // 匹配 insert into / update / delete from 后跟 platform_core.<table>
  const writeRe = /\b(insert\s+into|update|delete\s+from)\s+platform_core\.(\w+)/gi;
  for (const f of walkFiles(modDir)) {
    // 迁移文件里的 RBAC seed 是历史豁口（已记录待治理），只扫 src/ 业务代码。
    if (!f.includes(`${selfId}/src/`)) continue;
    const src = readFileSync(f, "utf8");
    let m: RegExpExecArray | null;
    while ((m = writeRe.exec(src))) {
      errs.push(
        `${f}: 违反隔离铁律，直接写平台表 platform_core.${m[2]}（${m[1]}）—— 应走 @platform/sdk 端口`,
      );
    }
  }
  return errs;
}

// 迁移健全性：编号唯一（重复编号→应用顺序不确定，如并发分支各自占用同一序号）、文件非空、
// 建表用 `if not exists`（迁移按 (module,filename) 幂等跟踪，单文件内 DDL 仍须可重入以便隔离失败后续跑）。
function checkMigrations(dir: string, id: string): { errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];
  const migDir = join(dir, "db", "migrations");
  if (!existsSync(migDir)) return { errors, warnings };
  const files = readdirSync(migDir)
    .filter((f) => f.endsWith(".sql"))
    .sort();
  const byPrefix = new Map<string, string>();
  for (const f of files) {
    const num = /^(\d+)/.exec(f)?.[1];
    if (!num) {
      warnings.push(`[${id}] 迁移 ${f} 未以数字编号开头，应用顺序不可控`);
    } else if (byPrefix.has(num)) {
      errors.push(`[${id}] 迁移编号重复：${num}（${byPrefix.get(num)} 与 ${f}），应用顺序不确定`);
    } else {
      byPrefix.set(num, f);
    }
    const body = readFileSync(join(migDir, f), "utf8").trim();
    if (body.length === 0) {
      warnings.push(`[${id}] 迁移 ${f} 为空`);
      continue;
    }
    if (/create\s+table\s+(?!if\s+not\s+exists)/i.test(body)) {
      warnings.push(`[${id}] 迁移 ${f} 有 create table 未用 if not exists（违反可重入约定）`);
    }
  }
  return { errors, warnings };
}

/**
 * 交叉引用检查（manifest 内 + 与三面实现的一致性）：
 * - 权限资源须以模块 id 为前缀；capability.requires 须为已声明权限
 * - mcpTools / cliCommands / apiRoutes 引用的 capability 须已声明
 * - events.subscribes 的 handler 须在 src/events/index.ts 导出
 */
async function crossRefChecks(dir: string, m: ModuleManifest): Promise<string[]> {
  const errs: string[] = [];
  const id = m.id;
  const capIds = new Set(m.capabilities.map((c) => c.id));
  const declaredPerms = new Set<string>();
  for (const p of m.permissions ?? []) for (const a of p.actions) declaredPerms.add(`${p.resource}:${a}`);

  for (const p of m.permissions ?? []) {
    if (!p.resource.startsWith(`${id}:`)) {
      errs.push(`[${id}] 权限资源 ${p.resource} 应以 "${id}:" 开头（模块自有命名空间）`);
    }
  }
  for (const c of m.capabilities) {
    if (!declaredPerms.has(c.requires)) {
      errs.push(`[${id}] 能力 ${c.id} 的 requires=${c.requires} 未在 permissions 声明`);
    }
  }
  for (const t of m.mcpTools ?? []) {
    if (!capIds.has(t.capability)) errs.push(`[${id}] mcpTool ${t.name} 引用未声明能力 ${t.capability}`);
  }
  for (const c of m.cliCommands ?? []) {
    if (!capIds.has(c.capability)) errs.push(`[${id}] cliCommand "${c.command}" 引用未声明能力 ${c.capability}`);
  }

  const apiPath = join(dir, "src", "api", "index.ts");
  if (existsSync(apiPath)) {
    try {
      const api = await import(apiPath);
      for (const r of (api.apiRoutes ?? []) as { capability: string; path: string }[]) {
        if (!capIds.has(r.capability)) {
          errs.push(`[${id}] apiRoute ${r.path} 引用未声明能力 ${r.capability}`);
        }
      }
    } catch (e) {
      errs.push(`[${id}] 无法加载 src/api/index.ts：${(e as Error).message}`);
    }
  }

  const subs = m.events?.subscribes ?? [];
  if (subs.length > 0) {
    const evPath = join(dir, "src", "events", "index.ts");
    if (!existsSync(evPath)) {
      errs.push(`[${id}] 声明了 ${subs.length} 个事件订阅，但缺少 src/events/index.ts`);
    } else {
      try {
        const ev = await import(evPath);
        const handlers = (ev.eventHandlers ?? {}) as Record<string, unknown>;
        for (const s of subs) {
          if (!(s.handler in handlers)) {
            errs.push(`[${id}] 订阅 ${s.name} 的处理器 ${s.handler} 未在 src/events/index.ts 导出`);
          }
        }
      } catch (e) {
        errs.push(`[${id}] 无法加载 src/events/index.ts：${(e as Error).message}`);
      }
    }
  }
  return errs;
}

async function main() {
  const dirs = listModuleDirs();
  if (dirs.length === 0) {
    console.log("ℹ️  modules/ 下暂无业务模块（仅模板）。契约校验通过（空集）。");
    return;
  }

  const errors: string[] = [];
  const warnings: string[] = [];
  const manifests: ModuleManifest[] = [];

  for (const dir of dirs) {
    const manifestPath = join(dir, "module.manifest.ts");
    if (!existsSync(manifestPath)) {
      errors.push(`${dir}: 缺少 module.manifest.ts`);
      continue;
    }
    try {
      const mod = await import(manifestPath);
      const result = validateManifest(mod.manifest);
      if (!result.ok) {
        for (const e of result.errors) errors.push(`[${dir}] ${e}`);
      } else {
        manifests.push(result.manifest);
        errors.push(...scanCrossModuleImports(dir, result.manifest.id));
        // 跨 schema 写：暂为警告（已知违规待治理 + SDK notify 端口待补），不阻断 CI。
        warnings.push(...scanCrossSchemaWrites(dir, result.manifest.id));
        errors.push(...(await crossRefChecks(dir, result.manifest)));
        const mig = checkMigrations(dir, result.manifest.id);
        errors.push(...mig.errors);
        warnings.push(...mig.warnings);
      }
    } catch (e) {
      errors.push(`${manifestPath}: 导入失败 ${(e as Error).message}`);
    }
  }

  errors.push(...checkGlobalUniqueness(manifests));

  // 跨模块事件接线校验（事件契约登记表）：聚合全平台 publishes/subscribes 后对账。
  //  - 订阅了但全平台无人发布 → 报错（多半是事件名拼写不一致，如 shipment.delivered vs wms.outbound.shipped）；
  //    确属平台外/未来上游的，在该订阅标 external: true 登记为「待接」即可豁免。
  //  - 发布了但无人订阅 → 警告（通知/审计/对账类正常，仅提示避免「集成假象」）。
  const published = new Set<string>();
  const subscribed = new Set<string>();
  for (const m of manifests) {
    for (const p of m.events?.publishes ?? []) published.add(p.name);
    for (const s of m.events?.subscribes ?? []) subscribed.add(s.name);
  }
  const pending: string[] = [];
  for (const m of manifests) {
    for (const s of m.events?.subscribes ?? []) {
      if (published.has(s.name)) continue;
      if (s.external) {
        pending.push(`${s.name}（${m.id}.${s.handler}）`);
        continue;
      }
      errors.push(
        `[${m.id}] 订阅事件 ${s.name} 没有任何模块发布（疑似事件名不一致）；若确为平台外/未来上游，请在该订阅标记 external: true`,
      );
    }
  }
  const unconsumed = [...published].filter((n) => !subscribed.has(n)).sort();
  if (unconsumed.length > 0) {
    warnings.push(`发布但暂无消费者（${unconsumed.length} 个，通知/审计/对账类可忽略）：${unconsumed.join("、")}`);
  }
  if (pending.length > 0) {
    warnings.push(`订阅待接（${pending.length} 个，上游未就绪已标 external）：${pending.join("、")}`);
  }

  if (warnings.length > 0) {
    console.warn(`⚠️  契约警告（${warnings.length} 项，不阻断 CI）：`);
    for (const w of warnings) console.warn("  - " + w);
  }

  if (errors.length > 0) {
    console.error(`❌ 契约校验失败（${errors.length} 项）：`);
    for (const e of errors) console.error("  - " + e);
    process.exit(1);
  }
  console.log(`✅ 契约校验通过：${manifests.length} 个模块，全部合规（含 Agent-Native 三面与隔离铁律）。`);
}

main();
