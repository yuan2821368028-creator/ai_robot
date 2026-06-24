/**
 * sdk-events：领域事件发布门面。
 * 实际投递走平台 BFF 的 outbox→NATS（与业务写同事务保证不丢），SDK 只定义类型与端口。
 * 事件名需在模块 manifest.events.publishes 声明并全局唯一。
 */

export interface DomainEvent<T = unknown> {
  /** 事件名，如 "demo.item.created"（须在 manifest 声明） */
  name: string;
  payload: T;
}

/** 由平台宿主注入的事件发布端口（写 outbox）。 */
export interface EventPublisher {
  publish<T>(name: string, payload: T): Promise<void>;
}

/**
 * 声明一个带类型的事件工厂，约束 payload 类型并复用事件名。
 * const ItemCreated = defineEvent<{ id: string }>("demo.item.created");
 * await events.publish(...ItemCreated({ id }))  →  publish(name, payload)
 */
export function defineEvent<T>(name: string) {
  return (payload: T): DomainEvent<T> => ({ name, payload });
}

/** 便捷：发布一个由 defineEvent 构造的事件。 */
export function emit<T>(publisher: EventPublisher, evt: DomainEvent<T>) {
  return publisher.publish(evt.name, evt.payload);
}

// ---------------- 订阅侧（跨模块响应） ----------------

import type { AuthContext } from "./auth.js";

/** 收到的领域事件（订阅侧）。 */
export interface InboundEvent<T = unknown> {
  subject: string;
  payload: T;
}

/**
 * 模块事件处理器：响应订阅的领域事件。由平台事件宿主以系统身份调用（ctx 为 service 主体，dataScope=all）。
 * 约定：在 modules/<id>/src/events/index.ts 导出 `eventHandlers: Record<string, EventHandler>`，
 * 其 key 与 manifest.events.subscribes[].handler 对应。
 */
export type EventHandler<T = unknown> = (
  ctx: AuthContext,
  evt: InboundEvent<T>,
) => Promise<void> | void;
