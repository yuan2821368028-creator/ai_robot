import { join, resolve } from "node:path";
import { loadManifests } from "./registry.js";

/**
 * 模块常驻运行时宿主:bff 启动后,对每个导出了 startRuntime() 的模块调用一次。
 * 用于"入站轮询/长连接"这类请求驱动之外的后台循环(如 wecom-bot 轮询解密 message.db)。
 * 模块自身负责防御(缺外部依赖时空转);某模块 startRuntime 失败被隔离,不拖垮平台与其它模块。
 */
const ROOT = resolve(import.meta.dirname, "../../../..");

export async function startModuleRuntimes(): Promise<void> {
  const manifests = await loadManifests();
  let started = 0;
  for (const m of manifests) {
    let mod: { startRuntime?: () => Promise<void> };
    try {
      mod = await import(join(ROOT, "modules", m.id, "src", "index.ts"));
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(`[module-runtime] 加载 ${m.id} index 失败:`, (e as Error).message);
      continue;
    }
    if (typeof mod.startRuntime !== "function") continue;
    try {
      await mod.startRuntime();
      started += 1;
      // eslint-disable-next-line no-console
      console.log(`[module-runtime] ✓ ${m.id} 运行时已启动`);
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(`[module-runtime] ✗ ${m.id} startRuntime:`, (e as Error).message);
    }
  }
  if (started > 0) {
    // eslint-disable-next-line no-console
    console.log(`⚙️  已启动 ${started} 个模块运行时`);
  }
}
