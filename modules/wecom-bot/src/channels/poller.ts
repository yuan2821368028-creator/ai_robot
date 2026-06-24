/**
 * 入站渠道:轮询 message.db。定期调用 reader.pollNew,把新消息逐条回调给上层(→ Agent loop)。
 * 持有 lastId 游标。实现 agent 负责 setInterval/退避、错误隔离、allow/ignore 过滤来源。
 */
import { readFile } from "node:fs/promises";
import type { UnifiedMessage } from "../types.js";
import { WECOM_KEY_FILE } from "../config.js";
import { pollNew } from "../decrypt/reader.js";

const DEFAULT_INTERVAL_MS = 2000;

export interface PollerOptions {
  dataDir: string;
  keyHex: string;
  /** 轮询间隔(毫秒) */
  intervalMs: number;
  /** 仅处理这些群(空=全部) */
  allow?: string[];
  /** 忽略这些群 */
  ignore?: string[];
  /** 忽略这些来源 id(防环:机器人自己/已知 bot 账号) */
  ignoreSenders?: string[];
  /** 每条新消息的回调 */
  onMessage: (msg: UnifiedMessage) => void | Promise<void>;
}

export class Poller {
  private lastId = 0n;
  private primed = false;
  private timer?: ReturnType<typeof setTimeout>;
  private running = false;
  private ticking = false;

  constructor(private readonly opts: PollerOptions) {}

  /** 开始轮询。 */
  start(): void {
    if (this.running) return;
    this.running = true;
    this.schedule();
  }

  /** 停止轮询。 */
  stop(): void {
    this.running = false;
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = undefined;
    }
  }

  private schedule(): void {
    const interval = this.opts.intervalMs > 0 ? this.opts.intervalMs : DEFAULT_INTERVAL_MS;
    this.timer = setTimeout(() => {
      void this.tick().finally(() => {
        if (this.running) this.schedule();
      });
    }, interval);
  }

  /** 单轮:每轮重读 key(可轮换),拉新消息,逐条回调。错误隔离在轮内。 */
  private async tick(): Promise<void> {
    if (this.ticking) return;
    this.ticking = true;
    try {
      const keyHex = await this.currentKey();
      const allow = this.opts.allow ?? [];
      const ignore = this.opts.ignore ?? [];
      const ignoreSenders = new Set(this.opts.ignoreSenders ?? []);

      const { rows, lastId } = await pollNew(this.opts.dataDir, keyHex, this.lastId, allow, ignore);
      this.lastId = lastId;

      // 首轮只把游标对齐到当前最新,不回放历史(避免重启重刷历史里的唤醒/追问/名字消息)。
      if (!this.primed) {
        this.primed = true;
        console.log(`[wecom-bot poller] 首轮对齐游标 lastId=${lastId},仅处理此后新消息`);
        return;
      }

      for (const msg of rows) {
        if (ignoreSenders.has(msg.senderId)) continue;
        await this.opts.onMessage(msg);
      }
    } catch (err) {
      console.error("[wecom-bot poller] tick failed:", err);
    } finally {
      this.ticking = false;
    }
  }

  /** 每轮从 WECOM_KEY_FILE 重读 hex key(支持外部轮换);读不到则回退构造入参 keyHex。 */
  private async currentKey(): Promise<string> {
    if (!WECOM_KEY_FILE) return this.opts.keyHex;
    try {
      return (await readFile(WECOM_KEY_FILE, "utf8")).trim();
    } catch {
      return this.opts.keyHex;
    }
  }
}
