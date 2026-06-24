import { Controller, Get } from "@nestjs/common";
import { Public } from "./auth/auth.guard.js";
import { EventsService } from "./events/events.service.js";
import { sql } from "./db/pg.js";
import { loadManifests } from "./modules/registry.js";

@Controller()
@Public()
export class HealthController {
  constructor(private readonly events: EventsService) {}

  /** 存活探针：进程在跑即 ok。 */
  @Get("health")
  health() {
    return { status: "ok", service: "bff", ts: new Date().toISOString() };
  }

  /** 就绪探针：核心依赖（PG / NATS / 模块装配）齐了才算 ready，供 ops/监控判断可否对外服务。 */
  @Get("health/ready")
  async ready() {
    const checks: Record<string, { ok: boolean; detail?: string }> = {};

    try {
      await sql`select 1`;
      checks.postgres = { ok: true };
    } catch (e) {
      checks.postgres = { ok: false, detail: (e as Error).message };
    }

    const ev = await this.events.status().catch(() => null);
    checks.nats = {
      ok: !!ev?.natsConnected,
      detail: ev ? `pending=${ev.pending}, delivered=${ev.delivered}` : "unavailable",
    };

    try {
      const m = await loadManifests();
      checks.modules = { ok: true, detail: `${m.length} loaded` };
    } catch (e) {
      checks.modules = { ok: false, detail: (e as Error).message };
    }

    const ok = Object.values(checks).every((c) => c.ok);
    return { status: ok ? "ready" : "degraded", ts: new Date().toISOString(), checks };
  }

  @Get()
  root() {
    return { message: "robot-erp-platform BFF", docs: "/api/health" };
  }
}
