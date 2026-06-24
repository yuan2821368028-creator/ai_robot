/**
 * 企微官方「智能机器人」长连接客户端(从 AstrBot wecom_ai_bot 协议移植)。
 * 纯 WS + JSON(长连接不加密):subscribe(bot_id+secret) → 收 aibot_msg_callback(被@消息)
 * → onMessage 回调出回复 → aibot_respond_msg 流式回写。断线指数退避重连(1→30s),心跳 ping。
 * 收 = 官方被@;发 = 官方流式气泡。与 webhook(主动推)、解密(读全量)三路互补。
 */
import { randomUUID } from "node:crypto";

import { WebSocket } from "ws";

const DEFAULT_WS_URL = "wss://openws.work.weixin.qq.com";

export interface InboundMsg {
  /** 群聊 chatid(单聊为空) */
  groupId: string;
  /** "group" | "single" */
  chatType: string;
  senderId: string;
  text: string;
}

export interface AiBotOptions {
  botId: string;
  secret: string;
  wsUrl?: string;
  heartbeatSec?: number;
  /** 收到被@消息 → 返回回复文本(null=不回);客户端用官方流式回写。 */
  onMessage: (msg: InboundMsg) => Promise<null | string>;
}

function newReqId(): string {
  return randomUUID().replace(/-/g, "");
}
function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

interface Pending {
  resolve: (v: Record<string, unknown>) => void;
  reject: (e: Error) => void;
  timer: ReturnType<typeof setTimeout>;
}

export class AiBotClient {
  private ws?: WebSocket;
  private stopped = false;
  private reconnectMs = 1000;
  private hbTimer?: ReturnType<typeof setInterval>;
  private readonly pending = new Map<string, Pending>();
  /** 已处理消息 msgid:企微可能因网络等原因重复回调同一条,官方要求按 msgid 排重。 */
  private readonly seenMsgIds = new Set<string>();

  constructor(private readonly opts: AiBotOptions) {}

  start(): void {
    this.stopped = false;
    void this.loop();
  }

  stop(): void {
    this.stopped = true;
    this.cleanup();
    try {
      this.ws?.close();
    } catch {
      /* ignore */
    }
  }

  private async loop(): Promise<void> {
    while (!this.stopped) {
      try {
        await this.runOnce();
        this.reconnectMs = 1000;
      } catch (e) {
        console.error("[aibot] 连接异常:", (e as Error).message);
      }
      if (this.stopped) break;
      await sleep(this.reconnectMs);
      this.reconnectMs = Math.min(this.reconnectMs * 2, 30_000);
    }
  }

  private runOnce(): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const ws = new WebSocket(this.opts.wsUrl || DEFAULT_WS_URL);
      this.ws = ws;
      let settled = false;
      const done = (err?: Error): void => {
        if (settled) return;
        settled = true;
        this.cleanup();
        if (err) reject(err);
        else resolve();
      };
      ws.on("open", () => {
        void this.subscribe()
          .then(() => {
            this.startHeartbeat();
            console.log("[aibot] 订阅成功,智能机器人长连接已建立");
          })
          .catch((e) => {
            done(e as Error);
            try {
              ws.close();
            } catch {
              /* ignore */
            }
          });
      });
      ws.on("message", (data: Buffer) => this.onFrame(data.toString()));
      ws.on("close", () => done());
      ws.on("error", (e) => done(e as Error));
    });
  }

  private async subscribe(): Promise<void> {
    const resp = await this.sendAndWait(
      "aibot_subscribe",
      newReqId(),
      { bot_id: this.opts.botId, secret: this.opts.secret },
      10_000,
    );
    const errcode = resp.errcode as number | undefined;
    if (errcode && errcode !== 0) {
      throw new Error(`订阅失败 errcode=${errcode} ${(resp.errmsg as string) ?? ""}`);
    }
  }

  private startHeartbeat(): void {
    const sec = Math.max(this.opts.heartbeatSec ?? 30, 5);
    this.hbTimer = setInterval(() => this.send("ping", newReqId(), {}), sec * 1000);
  }

  private onFrame(text: string): void {
    let frame: Record<string, any>;
    try {
      frame = JSON.parse(text);
    } catch {
      return;
    }
    if (frame.cmd === "aibot_msg_callback") {
      void this.handleInbound(frame);
      return;
    }
    // 其余(subscribe/ping/respond 的响应)按 req_id 解 pending
    const id = frame.headers?.req_id as string | undefined;
    const p = id ? this.pending.get(id) : undefined;
    if (p && id) {
      clearTimeout(p.timer);
      this.pending.delete(id);
      p.resolve(frame);
    }
  }

  private async handleInbound(frame: Record<string, any>): Promise<void> {
    const body = frame.body ?? {};
    const id = frame.headers?.req_id as string | undefined;
    if (body.msgtype && body.msgtype !== "text") {
      // TEMP 探针:抓企微对语音/图片等非文本消息的回调结构(决定语音识别怎么接)。验证后删。
      console.log("[aibot][非文本回调]", JSON.stringify({ msgtype: body.msgtype, body }));
    }
    if (!id || body.msgtype !== "text") return; // 当前仅文本
    // 排重:企微可能重复回调同一条消息(msgid 唯一),不拦就会重复回复。同步加入,先到先处理。
    const msgid = typeof body.msgid === "string" ? body.msgid : "";
    if (msgid) {
      if (this.seenMsgIds.has(msgid)) return;
      this.seenMsgIds.add(msgid);
      if (this.seenMsgIds.size > 1000) {
        for (const m of [...this.seenMsgIds].slice(0, 500)) this.seenMsgIds.delete(m);
      }
    }
    const msg: InboundMsg = {
      groupId: body.chattype === "group" ? (body.chatid ?? "") : "",
      chatType: body.chattype ?? "",
      senderId: body.from?.userid ?? "",
      text: body.text?.content ?? "",
    };
    try {
      const reply = await this.opts.onMessage(msg);
      if (reply && reply.trim()) await this.reply(id, msg, reply.trim());
    } catch (e) {
      console.error("[aibot] 处理消息失败:", (e as Error).message);
    }
  }

  /** 官方流式回写:单帧 finish:true 的完整内容,复用入站 req_id。 */
  private async reply(id: string, msg: InboundMsg, content: string): Promise<void> {
    const streamId = `${msg.groupId || msg.senderId}_${newReqId().slice(0, 10)}`;
    await this.sendAndWait(
      "aibot_respond_msg",
      id,
      { msgtype: "stream", stream: { id: streamId, finish: true, content } },
      10_000,
    ).catch((e) => console.error("[aibot] 回复失败:", (e as Error).message));
  }

  /** 长连接是否就绪(可主动推)。 */
  get ready(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  /**
   * 主动推送(aibot_send_msg):无需被@,按 chatid 直接推到群/单聊。
   * 前提:该会话 24h 内有用户给机器人发过消息(否则企微拒发)。群聊 chat_type=2,单聊=1。
   */
  async sendToChat(chatid: string, content: string, chatType = 2): Promise<void> {
    if (!this.ready) throw new Error("长连接未就绪");
    const resp = await this.sendAndWait(
      "aibot_send_msg",
      newReqId(),
      { chatid, chat_type: chatType, msgtype: "markdown", markdown: { content } },
      10_000,
    );
    const errcode = resp.errcode as number | undefined;
    if (errcode && errcode !== 0) {
      throw new Error(`aibot_send_msg errcode=${errcode} ${(resp.errmsg as string) ?? ""}`);
    }
  }

  private send(cmd: string, id: string, body: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ cmd, headers: { req_id: id }, body }));
    }
  }

  /** 发命令并等响应(指定 req_id;回复消息要复用入站 req_id)。 */
  private sendAndWait(
    cmd: string,
    id: string,
    body: unknown,
    timeoutMs: number,
  ): Promise<Record<string, unknown>> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${cmd} 超时`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      this.send(cmd, id, body);
    });
  }

  private cleanup(): void {
    if (this.hbTimer) {
      clearInterval(this.hbTimer);
      this.hbTimer = undefined;
    }
    for (const p of this.pending.values()) clearTimeout(p.timer);
    this.pending.clear();
    if (this.ws) {
      try {
        this.ws.removeAllListeners();
      } catch {
        /* ignore */
      }
    }
  }
}
