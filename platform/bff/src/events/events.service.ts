import { Injectable, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { connect, type NatsConnection, StringCodec } from "nats";
import { jsonb, sql } from "../db/pg.js";
import { ensureCoreSchema } from "../db/migrate.js";

const sc = StringCodec();

/**
 * 事件总线：outbox 模式。
 * publish() 写 platform_core.outbox（可与业务写同事务）→ relay 轮询未投递行 → 发到 NATS。
 * 同时订阅 erp.> 收事件（演示用，记录最近若干条）。
 */
@Injectable()
export class EventsService implements OnModuleInit, OnModuleDestroy {
  private nc: NatsConnection | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;
  private healthTimer: ReturnType<typeof setInterval> | null = null;
  private backlogAlerting = false;
  private received: { subject: string; payload: unknown; at: string }[] = [];

  async onModuleInit() {
    await ensureCoreSchema();
    try {
      this.nc = await connect({ servers: process.env.NATS_URL ?? "nats://localhost:4222" });
      this.subscribe();
      this.timer = setInterval(() => void this.relay(), 1000);
      // eslint-disable-next-line no-console
      console.log("🔌 NATS connected; outbox relay started");
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error("[events] NATS 连接失败，事件仅入 outbox：", (e as Error).message);
    }
    // outbox 积压告警：NATS 未连/投递滞后时 outbox 会持续堆积，独立轮询（不依赖 NATS）+ 滞回，避免静默失联。
    this.healthTimer = setInterval(() => void this.checkBacklog(), 30_000);
  }

  async onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
    if (this.healthTimer) clearInterval(this.healthTimer);
    await this.nc?.drain();
  }

  /** outbox 积压告警：pending 超阈值告警一次（滞回到半阈值才复位），避免每 tick 刷屏。 */
  private async checkBacklog() {
    const [r] = await sql<{ n: number }[]>`
      select count(*)::int n from platform_core.outbox where published_at is null
    `;
    const pending = r?.n ?? 0;
    const threshold = Number(process.env.OUTBOX_BACKLOG_THRESHOLD ?? 1000);
    if (pending > threshold && !this.backlogAlerting) {
      this.backlogAlerting = true;
      // eslint-disable-next-line no-console
      console.error(
        `[events] ⚠️ outbox 积压 ${pending} 条（阈值 ${threshold}）：NATS 未连接或消费滞后，事件投递延迟`,
      );
    } else if (pending <= threshold / 2 && this.backlogAlerting) {
      this.backlogAlerting = false;
      // eslint-disable-next-line no-console
      console.log(`[events] outbox 积压已回落至 ${pending} 条`);
    }
  }

  /**
   * 供模块事件宿主注册订阅；subject 支持 NATS 通配（如 "pms.project.*"）。
   * 回调拿到解码后的 payload；处理出错被隔离（不影响其它订阅）。
   */
  subscribeSubject(
    subject: string,
    cb: (payload: unknown, subject: string) => Promise<void> | void,
  ) {
    if (!this.nc) {
      // eslint-disable-next-line no-console
      console.error(`[events] NATS 未连接，订阅 ${subject} 未生效`);
      return;
    }
    const sub = this.nc.subscribe(subject);
    void (async () => {
      for await (const m of sub) {
        let payload: unknown = sc.decode(m.data);
        try {
          payload = JSON.parse(payload as string);
        } catch {
          /* 非 JSON，原样 */
        }
        try {
          await cb(payload, m.subject);
        } catch (e) {
          // eslint-disable-next-line no-console
          console.error(`[events] 订阅 ${subject} 处理出错：`, (e as Error).message);
        }
      }
    })();
  }

  private subscribe() {
    if (!this.nc) return;
    const sub = this.nc.subscribe(">");
    void (async () => {
      for await (const m of sub) {
        let payload: unknown = sc.decode(m.data);
        try {
          payload = JSON.parse(payload as string);
        } catch {
          /* 非 JSON，原样 */
        }
        this.received.unshift({ subject: m.subject, payload, at: new Date().toISOString() });
        this.received = this.received.slice(0, 50);
      }
    })();
  }

  /** 发布事件：写 outbox（relay 异步投递 NATS）。业务可在自身事务里调用同款 SQL。 */
  async publish(subject: string, payload: unknown) {
    const [row] = await sql<{ id: string }[]>`
      insert into platform_core.outbox (subject, payload)
      values (${subject}, ${jsonb(payload)})
      returning id
    `;
    return { id: row!.id, subject };
  }

  /** outbox relay：投递未发送事件到 NATS，标记 published_at。 */
  private async relay() {
    if (!this.nc) return;
    const rows = await sql<
      { id: string; subject: string; payload: unknown; created_at: string }[]
    >`
      select id, subject, payload, created_at from platform_core.outbox
      where published_at is null order by id limit 50
    `;
    for (const r of rows) {
      // 标准事件信封：带 id（消费侧据此幂等去重）与 occurredAt。
      const envelope = {
        id: String(r.id),
        subject: r.subject,
        occurredAt: r.created_at,
        data: r.payload,
      };
      this.nc.publish(r.subject, sc.encode(JSON.stringify(envelope)));
      await sql`update platform_core.outbox set published_at = now() where id = ${r.id}`;
    }
  }

  async status() {
    const [p] = await sql<{ pending: number }[]>`
      select count(*)::int pending from platform_core.outbox where published_at is null
    `;
    const [d] = await sql<{ delivered: number }[]>`
      select count(*)::int delivered from platform_core.outbox where published_at is not null
    `;
    return {
      natsConnected: !!this.nc,
      pending: p?.pending ?? 0,
      delivered: d?.delivered ?? 0,
      received: this.received.slice(0, 20),
    };
  }
}
