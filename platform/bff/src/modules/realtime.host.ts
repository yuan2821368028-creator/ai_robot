import type { INestApplication } from "@nestjs/common";
import { resolvePrincipal } from "../auth/token.js";

/**
 * 平台实时通道(SSE)。原生 Express 挂载，绕过 Nest 响应信封；浏览器用 EventSource 订阅。
 * 房间制 pub/sub + 在线人数(presence)。承载 hr 白板/文档的协作事件(谁在看、有更新→其他端 refetch)。
 * 持久化仍走 REST；本通道只传"瞬时协作事件"，不做 OT/CRDT 共同编辑。
 *
 *   订阅:  GET  /api/realtime/stream?room=hr:meeting:<id>&token=<jwt>
 *   广播:  POST /api/realtime/publish  { room, event, data }   (Authorization 头)
 *   在线:  GET  /api/realtime/presence?room=...
 *
 * 鉴权：三个端点都要求有效登录。EventSource 不能设请求头，故订阅允许 ?token= 透传 JWT。
 */
type Res = {
  write: (s: string) => void;
  end: () => void;
  setHeader: (k: string, v: string) => void;
  flushHeaders?: () => void;
};

const rooms = new Map<string, Set<Res>>();

function send(res: Res, payload: unknown) {
  res.write(`data: ${JSON.stringify(payload)}\n\n`);
}
function presence(room: string): number {
  return rooms.get(room)?.size ?? 0;
}
function broadcast(room: string, payload: unknown) {
  for (const res of rooms.get(room) ?? []) send(res, payload);
}

/** 解析调用方身份：优先 Authorization 头，其次 ?token=（EventSource 用）。失败/无效返回 null。 */
async function principalOf(req: any): Promise<{ sub: string } | null> {
  const header =
    req.headers?.authorization ??
    (req.query?.token ? `Bearer ${req.query.token}` : undefined);
  try {
    return (await resolvePrincipal(header)) as { sub: string } | null;
  } catch {
    return null;
  }
}
const unauth = (res: any) =>
  res.status(401).json({ code: 401, data: null, message: "未登录或登录已过期" });

export function mountRealtime(app: INestApplication): void {
  const expressApp = app.getHttpAdapter().getInstance();

  expressApp.get("/api/realtime/stream", async (req: any, res: any) => {
    if (!(await principalOf(req))) return unauth(res);
    const room = String(req.query.room ?? "");
    if (!room) {
      res.status(400).json({ code: 400, data: null, message: "缺少 room" });
      return;
    }
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache, no-transform");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no");
    res.flushHeaders?.();
    res.write(": connected\n\n");

    let set = rooms.get(room);
    if (!set) rooms.set(room, (set = new Set()));
    set.add(res);
    broadcast(room, { event: "presence", count: presence(room) });

    const hb = setInterval(() => res.write(": ping\n\n"), 25_000);
    req.on("close", () => {
      clearInterval(hb);
      set!.delete(res);
      if (set!.size === 0) rooms.delete(room);
      broadcast(room, { event: "presence", count: presence(room) });
    });
  });

  expressApp.post("/api/realtime/publish", async (req: any, res: any) => {
    if (!(await principalOf(req))) return unauth(res);
    const readBody = (): Promise<any> =>
      req.body !== undefined
        ? Promise.resolve(req.body)
        : new Promise((resolve) => {
            let d = "";
            req.on("data", (c: Buffer) => (d += c));
            req.on("end", () => {
              try {
                resolve(d ? JSON.parse(d) : {});
              } catch {
                resolve({});
              }
            });
            req.on("error", () => resolve({}));
          });
    void readBody().then((body) => {
      const { room, event, data } = body ?? {};
      if (!room || !event) {
        res.status(400).json({ code: 400, data: null, message: "缺少 room/event" });
        return;
      }
      broadcast(String(room), { event: String(event), data: data ?? null });
      res.json({ code: 0, data: { delivered: presence(String(room)) }, message: "success" });
    });
  });

  expressApp.get("/api/realtime/presence", async (req: any, res: any) => {
    if (!(await principalOf(req))) return unauth(res);
    res.json({ code: 0, data: { count: presence(String(req.query.room ?? "")) }, message: "success" });
  });

  // eslint-disable-next-line no-console
  console.log("📡 实时通道已挂载（SSE：/api/realtime/stream|publish|presence）");
}
