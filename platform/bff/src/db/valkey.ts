import Redis from "ioredis";

/** Valkey/Redis 连接。用于缓存监控、在线会话登记与强制下线。 */
const client = new Redis(process.env.VALKEY_URL ?? "redis://localhost:6380", {
  maxRetriesPerRequest: null,
});

/**
 * 兼容旧 Bun RedisClient 的 `send(cmd, args[])` 形态：转发到 ioredis 的
 * `call(cmd, ...args)`，返回原始回复（INFO→string、GET→string|null、
 * DBSIZE→number、SCAN→[cursor, keys] 等），调用方无需改动。
 */
export const valkey = {
  send: (cmd: string, args: (number | string)[] = []) =>
    client.call(cmd, ...args),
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
