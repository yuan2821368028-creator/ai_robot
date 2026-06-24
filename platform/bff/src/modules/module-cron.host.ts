import { join, resolve } from "node:path";
import type { AuthContext } from "@platform/sdk";
import { loadManifests } from "./registry.js";

/**
 * 模块定时任务宿主：启动时读取各模块 manifest 的 schedules，按 cron 表达式定时调用对应 capability。
 * 以 service 身份执行(绕过 Casbin，等价 CLI/Agent-in-shell)。capability id 与 core 方法名同名(全平台约定)。
 * 依赖无：内置 5 段 cron 匹配器，每分钟 tick 一次；按服务器本地时区。
 */
const ROOT = resolve(import.meta.dirname, "../../../..");

/** 解析单个 cron 字段，判断 value 是否命中。支持 * / a / a-b / a,b / *​/n / a-b/n。 */
function fieldMatch(field: string, value: number): boolean {
  return field.split(",").some((part) => {
    const range = part.split("/")[0]!;
    const stepStr = part.split("/")[1];
    const step = stepStr ? Number(stepStr) : 1;
    if (range === "*") return value % step === 0;
    const [loS, hiS] = range.split("-");
    const lo = Number(loS);
    const hi = hiS ? Number(hiS) : lo;
    if (value < lo || value > hi) return false;
    return (value - lo) % step === 0;
  });
}

/** 5 段 cron：分 时 日 月 周(0=周日)。 */
function cronMatches(expr: string, d: Date): boolean {
  const [min, hour, dom, mon, dow] = expr.trim().split(/\s+/);
  if (!min || !hour || !dom || !mon || !dow) return false;
  return (
    fieldMatch(min, d.getMinutes()) &&
    fieldMatch(hour, d.getHours()) &&
    fieldMatch(dom, d.getDate()) &&
    fieldMatch(mon, d.getMonth() + 1) &&
    fieldMatch(dow, d.getDay())
  );
}

const serviceCtx = (): AuthContext => ({
  subjectId: "system:cron",
  subjectType: "service",
  roles: ["tenant-admin"],
  tenantId: "default",
  dataScope: "all",
});

export async function startModuleCron(): Promise<void> {
  const manifests = await loadManifests();
  const jobs: { module: string; cron: string; capability: string; run: (ctx: AuthContext, input: unknown) => Promise<unknown> }[] = [];

  for (const m of manifests) {
    if (!m.schedules?.length) continue;
    let core: Record<string, (ctx: AuthContext, input: unknown) => Promise<unknown>>;
    try {
      core = (await import(join(ROOT, "modules", m.id, "src", "core", "index.ts"))).core;
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(`[module-cron] 加载 ${m.id} core 失败：`, (e as Error).message);
      continue;
    }
    for (const s of m.schedules) {
      const fn = core[s.capability];
      if (typeof fn !== "function") {
        // eslint-disable-next-line no-console
        console.error(`[module-cron] ${m.id} 定时任务 capability ${s.capability} 在 core 不存在，跳过`);
        continue;
      }
      jobs.push({ module: m.id, cron: s.cron, capability: s.capability, run: fn });
    }
  }

  if (jobs.length === 0) return;

  let lastTick = "";
  setInterval(() => {
    void (async () => {
      const now = new Date();
      const minuteKey = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`;
      if (minuteKey === lastTick) return; // 同一分钟只跑一次
      lastTick = minuteKey;
      for (const j of jobs) {
        if (!cronMatches(j.cron, now)) continue;
        try {
          const r = await j.run(serviceCtx(), {});
          // eslint-disable-next-line no-console
          console.log(`[module-cron] ✓ ${j.module}.${j.capability}：`, JSON.stringify(r));
        } catch (e) {
          // eslint-disable-next-line no-console
          console.error(`[module-cron] ✗ ${j.module}.${j.capability}：`, (e as Error).message);
        }
      }
    })();
  }, 60_000);

  // eslint-disable-next-line no-console
  console.log(`⏰ 已注册 ${jobs.length} 个模块定时任务：${jobs.map((j) => `${j.module}.${j.capability}[${j.cron}]`).join(", ")}`);
}
