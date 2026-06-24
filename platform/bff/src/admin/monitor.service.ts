import { Injectable } from "@nestjs/common";
import { valkey, scanKeys } from "../db/valkey.js";

export interface OnlineSession {
  sub: string;
  name?: string;
  roles: string[];
  ip?: string;
  ua?: string;
  loginAt: number;
  lastAt: number;
}

/** 在线会话 key 前缀（AuthGuard 每次请求滑动续期 30 分钟）。 */
export const ONLINE_PREFIX = "online:";
/** 强制下线水位：该用户在此时间戳(ms)之前签发的 token 一律失效。 */
export const LOGOUT_CUT_PREFIX = "logout_cut:";
export const ONLINE_TTL = 1800;

function parseInfo(raw: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const line of raw.split(/\r?\n/)) {
    if (!line || line.startsWith("#")) continue;
    const i = line.indexOf(":");
    if (i > 0) out[line.slice(0, i)] = line.slice(i + 1);
  }
  return out;
}

function parseCommandStats(raw: string): { name: string; value: number }[] {
  const out: { name: string; value: number }[] = [];
  for (const line of raw.split(/\r?\n/)) {
    if (!line.startsWith("cmdstat_")) continue;
    const i = line.indexOf(":");
    const name = line.slice("cmdstat_".length, i);
    const calls = /calls=(\d+)/.exec(line)?.[1];
    if (name && calls) out.push({ name, value: Number(calls) });
  }
  return out.sort((a, b) => b.value - a.value);
}

@Injectable()
export class MonitorService {
  /** Redis/Valkey 概览：INFO 全量 + DBSIZE + 命令统计。 */
  async cacheInfo() {
    const raw = (await valkey.send("INFO", [])) as string;
    const info = parseInfo(raw);
    const dbSize = Number((await valkey.send("DBSIZE", [])) as unknown);
    const cmdRaw = (await valkey.send("INFO", ["commandstats"])) as string;
    return { info, dbSize, commandStats: parseCommandStats(cmdRaw) };
  }

  /** 在线会话列表（前端做假分页）。 */
  async onlineList(q?: { account?: string; ip?: string }) {
    const keys = await scanKeys(`${ONLINE_PREFIX}*`);
    const items: OnlineSession[] = [];
    for (const k of keys) {
      const v = (await valkey.send("GET", [k])) as string | null;
      if (v) {
        try {
          items.push(JSON.parse(v));
        } catch {
          // 跳过损坏会话记录
        }
      }
    }
    let list = items.sort((a, b) => b.lastAt - a.lastAt);
    if (q?.account)
      list = list.filter(
        (s) =>
          s.sub.includes(q.account!) || (s.name ?? "").includes(q.account!),
      );
    if (q?.ip) list = list.filter((s) => (s.ip ?? "").includes(q.ip!));
    return { items: list, total: list.length };
  }

  /** 强制下线：抬高该用户的失效水位 + 删除其在线记录。 */
  async forceLogout(sub: string) {
    await valkey.send("SET", [
      `${LOGOUT_CUT_PREFIX}${sub}`,
      String(Date.now()),
      "EX",
      "86400",
    ]);
    await valkey.send("DEL", [`${ONLINE_PREFIX}${sub}`]);
    return { ok: true };
  }
}
