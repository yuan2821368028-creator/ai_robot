#!/usr/bin/env tsx
/**
 * gen:module —— 从模板生成一个 Agent-Native 模块（core/web/api/mcp/cli/db/manifest）。
 *
 * 用法：
 *   pnpm gen:module <id> --name "中文名" --domain <domain>
 * 例：
 *   pnpm gen:module device-fleet --name "机器人本体" --domain iot-fleet
 *
 * 生成后默认即含三面，能通过 contracts:check。
 */
import { cpSync, existsSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

const DOMAINS = ["crm-pms", "supply-chain", "mes-aps", "fsm", "iot-fleet", "hr", "geo"];

function parseArgs(argv: string[]) {
  const [id, ...rest] = argv;
  const opts: Record<string, string> = {};
  for (let i = 0; i < rest.length; i += 2) {
    const k = rest[i]?.replace(/^--/, "");
    const v = rest[i + 1];
    if (k && v) opts[k] = v;
  }
  return { id, name: opts.name, domain: opts.domain };
}

function toCamel(kebab: string): string {
  return kebab.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
}
function toSnake(kebab: string): string {
  return kebab.replace(/-/g, "_");
}

function replacePlaceholders(content: string, map: Record<string, string>): string {
  return Object.entries(map).reduce(
    (acc, [k, v]) => acc.replaceAll(k, v),
    content,
  );
}

function processDir(dir: string, map: Record<string, string>) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, entry.name);
    if (entry.isDirectory()) {
      processDir(p, map);
    } else if (entry.name !== ".gitkeep") {
      const replaced = replacePlaceholders(readFileSync(p, "utf8"), map);
      writeFileSync(p, replaced);
    }
  }
}

function main() {
  const ROOT = resolve(import.meta.dirname, "../../..");
  const { id, name, domain } = parseArgs(process.argv.slice(2));

  if (!id || !/^[a-z][a-z0-9-]*$/.test(id)) {
    console.error("用法: pnpm gen:module <id:kebab-case> --name <中文名> --domain <domain>");
    process.exit(1);
  }
  if (!name) {
    console.error("缺少 --name <中文名>");
    process.exit(1);
  }
  if (!domain || !DOMAINS.includes(domain)) {
    console.error(`缺少/非法 --domain，可选: ${DOMAINS.join(", ")}`);
    process.exit(1);
  }

  const target = join(ROOT, "modules", id);
  if (existsSync(target)) {
    console.error(`目标已存在: ${target}`);
    process.exit(1);
  }

  const templateDir = join(import.meta.dirname, "..", "templates", "module");
  cpSync(templateDir, target, { recursive: true });

  const map: Record<string, string> = {
    __MODULE_ID__: id,
    __MODULE_NAME__: name,
    __MODULE_CAMEL__: toCamel(id),
    __DB_SCHEMA__: toSnake(id),
    __DOMAIN__: domain,
  };
  processDir(target, map);

  console.log(`✅ 已生成模块: modules/${id}`);
  console.log("   含: core / web / api / mcp / cli / db / module.manifest.ts（三面齐全）");
  console.log("   下一步: 填 capability 与三面实现 → pnpm contracts:check → 注册接入门户");
}

main();
