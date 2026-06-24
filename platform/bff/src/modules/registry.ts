import { existsSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import type { ModuleManifest } from "@platform/contracts";

/**
 * 模块注册表：扫描 modules/* 的 module.manifest.ts，构建平台可消费的注册信息。
 * 门户外壳据此渲染菜单/加载 remote；authz 据此注册权限。
 */
const ROOT = resolve(import.meta.dirname, "../../../..");
const MODULES_DIR = join(ROOT, "modules");

let cache: ModuleManifest[] | null = null;

export async function loadManifests(force = false): Promise<ModuleManifest[]> {
  if (cache && !force) return cache;
  const out: ModuleManifest[] = [];
  const includeLegacyGeo = process.env.ENABLE_LEGACY_GEO_MODULES === "1";
  if (existsSync(MODULES_DIR)) {
    for (const d of readdirSync(MODULES_DIR)) {
      if (d.startsWith("_") || d.startsWith(".")) continue;
      const dir = join(MODULES_DIR, d);
      if (!statSync(dir).isDirectory()) continue;
      const mf = join(dir, "module.manifest.ts");
      if (!existsSync(mf)) continue;
      try {
        const mod = await import(mf);
        const manifest = mod.manifest as ModuleManifest | undefined;
        if (!manifest) continue;
        if (manifest.domain === "geo" && !includeLegacyGeo) continue;
        out.push(manifest);
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error(`[registry] 加载失败 ${mf}:`, (e as Error).message);
      }
    }
  }
  cache = out;
  return out;
}

/** 门户消费的精简视图（不暴露内部实现细节） */
export interface ModuleRegistryEntry {
  id: string;
  name: string;
  domain: string;
  basePath: string;
  remoteName: string;
  remoteEntry: string;
  featureFlag: string;
  menu: ModuleManifest["frontend"]["menu"];
}

export async function getRegistry(): Promise<ModuleRegistryEntry[]> {
  const manifests = await loadManifests();
  return manifests.map((m) => ({
    id: m.id,
    name: m.name,
    domain: m.domain,
    basePath: m.frontend.basePath,
    remoteName: m.frontend.remoteName,
    remoteEntry: m.frontend.remoteEntry,
    featureFlag: m.featureFlag,
    menu: m.frontend.menu,
  }));
}

/** 全部权限 key（resource:action），供 authz 注册与 /me/permissions 计算 */
export async function getAllPermissionKeys(): Promise<string[]> {
  const manifests = await loadManifests();
  return manifests.flatMap((m) =>
    (m.permissions ?? []).flatMap((p) => p.actions.map((a) => `${p.resource}:${a}`)),
  );
}
