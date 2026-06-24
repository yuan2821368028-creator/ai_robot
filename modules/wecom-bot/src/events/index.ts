import type { EventHandler } from "@platform/sdk";

/**
 * 事件处理器(订阅侧 / 第四面)。
 * 平台事件宿主按 manifest.events.subscribes[].handler 找到这里的同名导出,收到对应 NATS 事件时
 * 以系统身份(ctx: service, dataScope=all)调用。本模块当前无订阅(subscribes 为空),故留空对象。
 * 需要跨模块联动时:在 manifest 加 subscribes 项,并在此导出同名 handler。
 */
export const eventHandlers: Record<string, EventHandler> = {};
