import { join, resolve } from "node:path";
import type { INestApplication } from "@nestjs/common";
import type { AuthContext, EventHandler } from "@platform/sdk";
import { loadManifests } from "./registry.js";
import { EventsService } from "../events/events.service.js";
import { AuditService } from "../audit/audit.service.js";
import { ConfigService } from "../config/config.service.js";
import { jsonb, sql } from "../db/pg.js";

/**
 * 模块事件宿主：把各模块 manifest.events.subscribes 声明的订阅，绑定到 NATS。
 * 收到事件 → 以系统身份(service, dataScope=all)构造 AuthContext → 调模块导出的 eventHandlers[handler] → 写审计。
 * 这样模块只写"对某事件做什么"，订阅/分发/隔离/审计由平台统一兜底（事件总线的订阅半边）。
 *
 * 模块约定：modules/<id>/src/events/index.ts 导出 `eventHandlers: Record<string, EventHandler>`，
 * key 对应 manifest.events.subscribes[].handler。
 */
const ROOT = resolve(import.meta.dirname, "../../../..");

export async function mountModuleEvents(
  app: INestApplication,
  skip: Set<string> = new Set(),
): Promise<void> {
  const manifests = await loadManifests();
  const events = app.get(EventsService, { strict: false });
  const audit = app.get(AuditService, { strict: false });
  const config = app.get(ConfigService, { strict: false });

  let count = 0;
  for (const m of manifests) {
    if (skip.has(m.id)) {
      // eslint-disable-next-line no-console
      console.warn(`[module-events] 模块 ${m.id} 已隔离（迁移失败），跳过其事件订阅`);
      continue;
    }
    if (!(await config.isEnabled(m.featureFlag))) {
      // eslint-disable-next-line no-console
      console.warn(`[module-events] 模块 ${m.id} feature flag 关闭，跳过其事件订阅`);
      continue;
    }
    const subs = m.events?.subscribes ?? [];
    if (subs.length === 0) continue;

    let mod: { eventHandlers?: Record<string, EventHandler> };
    try {
      mod = await import(join(ROOT, "modules", m.id, "src", "events", "index.ts"));
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(`[module-events] 加载 ${m.id} 的事件处理器失败：`, (e as Error).message);
      continue;
    }
    const handlers = mod.eventHandlers ?? {};

    for (const subscription of subs) {
      const handler = handlers[subscription.handler];
      if (!handler) {
        // eslint-disable-next-line no-console
        console.error(
          `[module-events] ${m.id} 订阅 ${subscription.name} 的处理器 ${subscription.handler} 未导出，跳过`,
        );
        continue;
      }
      const consumer = `${m.id}:${subscription.handler}`;
      events.subscribeSubject(subscription.name, async (raw, subject) => {
        // 解析事件信封 { id, subject, occurredAt, data }；兼容裸 payload。
        const env =
          raw && typeof raw === "object" && "id" in raw
            ? (raw as { id: string; data: unknown })
            : { id: null as string | null, data: raw };

        // 幂等「先抢占」：原子 INSERT 抢占 (consumer, event_id)，抢不到=已处理/正在处理 → 跳过。
        // 取代旧的 SELECT-then-INSERT（两步间有并发重复处理的竞态窗口，多实例部署下尤甚）。
        if (env.id) {
          const claimed = await sql`
            insert into platform_core.processed_event (consumer, event_id)
            values (${consumer}, ${env.id}) on conflict do nothing
            returning 1
          `;
          if (claimed.length === 0) return;
        }

        const ctx: AuthContext = {
          subjectId: `system:${m.id}`,
          subjectType: "service",
          roles: ["system"],
          tenantId: "default",
          dataScope: "all",
        };
        try {
          await handler(ctx, { subject, payload: env.data });
        } catch (e) {
          const msg = (e as Error).message;
          // 处理失败：落死信留痕（payload 完整，可人工重放）+ 回滚抢占（让重投/重放能再试），不静默吞错。
          if (env.id) {
            await sql`
              insert into platform_core.dead_event (consumer, event_id, subject, payload, error)
              values (${consumer}, ${env.id}, ${subject}, ${jsonb(env.data)}, ${msg})
              on conflict (consumer, event_id) do update
                set retry_count = platform_core.dead_event.retry_count + 1,
                    error = excluded.error,
                    failed_at = now()
            `;
            await sql`
              delete from platform_core.processed_event
              where consumer = ${consumer} and event_id = ${env.id}
            `;
          }
          // eslint-disable-next-line no-console
          console.error(`[module-events] ${consumer} 处理 ${subject} 失败，已落死信：`, msg);
          void audit.log({
            actor: `system:${m.id}`,
            actorKind: "service-account",
            tenantId: "default",
            action: `event:${subject}`,
            resource: subject,
            method: "EVENT",
            path: `/events/${subject}`,
            status: 500,
          });
          return;
        }

        void audit.log({
          actor: `system:${m.id}`,
          actorKind: "service-account",
          tenantId: "default",
          action: `event:${subject}`,
          resource: subject,
          method: "EVENT",
          path: `/events/${subject}`,
          status: 200,
        });
      });
      count++;
    }
  }
  // eslint-disable-next-line no-console
  console.log(`🔔 已挂载 ${count} 个模块事件订阅`);
}
