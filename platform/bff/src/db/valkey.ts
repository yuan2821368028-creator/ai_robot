import Redis from "ioredis";

import { setTimeout as sleep } from "node:timers/promises";

/** Valkey/Redis 连接。用于缓存监控、在线会话登记与强制下线。 */
const client = new Redis(process.env.VALKEY_URL ?? "redis://localhost:6380", {
  maxRetriesPerRequest: null,
  connectTimeout: 3000,
  lazyConnect: true,
});

/** 静默连接错误（避免 ioredis 全局 unhandled error 刷屏）。 */
client.on("error", () => {});

/** 首次连接尝试（后续由 ioredis 自动重连）。首次失败后标记不可用，避免请求排队挂起。 */
let ready = false;
(async () => {
  try {
    await client.connect();
    ready = true;
    console.log("🔗 Valkey 已连接");
  } catch {
    console.warn("⚠️ Valkey 不可用（Redis 未启动），在线会话/强制下线功能降级");
  }
})();

/**
 * 兼容旧 Bun RedisClient 的 `send(cmd, args[])` 形态：转发到 ioredis 的
 * `call(cmd, ...args)`，返回原始回复（INFO→string、GET→string|null、
 * DBSIZE→number、SCAN→[cursor, keys] 等），调用方无需改动。
 * 连接未就绪时返回 null（降级），不阻塞请求。
 */
async function sendSafe(cmd: string, args: (number | string)[] = []) {
  if (!ready) return null;
  try {
    return await Promise.race([
      client.call(cmd, ...args),
      sleep(2000).then(() => { throw new Error("Valkey 超时"); }),
    ]);
  } catch {
    return null;
  }
}

export const valkey = {
  send: sendSafe,
};

/** SCAN 遍历匹配 pattern 的所有 key（避免 KEYS 阻塞）。 */
export async function scanKeys(pattern: string): Promise<string[]> {
  const out: string[] = [];
  let cursor = "0";
  do {
    const [next, keys] = (await client.call(
      "SCAN",
      cursor,
      "MATCH",
      pattern,
      "COUNT",
      "200",
    )) as [string, string[]];
    out.push(...keys);
    cursor = next;
  } while (cursor !== "0");
  return out;
}
