/**
 * 出站渠道:企微群机器人 Webhook。把文本回写到群。
 * 用全局 fetch(Node 22 内置),POST JSON。
 * 限频:模块级令牌桶(rate_limit_per_min),跨所有 webhook 共享 —— 保护本进程对企微的发送速率,超额排队等待不丢。
 * 长消息:超 long_message_threshold(码点数)按 long_message_mode 处理(segment 切多条 / image 暂回退 segment / none 原样)。
 */
import { loadSettings, type Settings } from "../core/settings.js";

/**
 * 模块级令牌桶。容量 = 每分钟配额,每 60s/配额 毫秒补 1 个令牌。
 * 跨 webhook 共享:企微限频是按整个机器人算的,这里护的是本进程的总发送速率。
 */
const bucket = {
  capacity: 0,
  tokens: 0,
  refillMs: 0,
  last: 0,
};

function reconfigureBucket(perMin: number): void {
  const cap = Math.max(1, Math.floor(perMin));
  if (bucket.capacity !== cap) {
    bucket.capacity = cap;
    // 配额变了:重置令牌为新容量,避免旧配额残留。
    bucket.tokens = cap;
    bucket.last = Date.now();
  }
  bucket.refillMs = 60_000 / cap;
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

/** 取一个令牌;不足则等到下一个令牌可用。串行化:同一时刻只有一个等待者前进,后来的天然排在其后。 */
let gate: Promise<void> = Promise.resolve();
async function acquire(perMin: number): Promise<void> {
  const prev = gate;
  let release!: () => void;
  gate = new Promise<void>((r) => (release = r));
  await prev;
  try {
    reconfigureBucket(perMin);
    for (;;) {
      const now = Date.now();
      const refilled = Math.floor((now - bucket.last) / bucket.refillMs);
      if (refilled > 0) {
        bucket.tokens = Math.min(bucket.capacity, bucket.tokens + refilled);
        bucket.last += refilled * bucket.refillMs;
      }
      if (bucket.tokens >= 1) {
        bucket.tokens -= 1;
        return;
      }
      await sleep(bucket.last + bucket.refillMs - now);
    }
  } finally {
    release();
  }
}

/** 按句末标点 + 长度阈值把长文本切成多段;每段不超过 threshold 码点。 */
function splitText(text: string, threshold: number): string[] {
  const chars = [...text];
  if (chars.length <= threshold) return [text];

  const segments: string[] = [];
  // 先按句末标点(中英)切句,再把句子贪心打包进不超阈值的段;单句超阈值再按码点硬切。
  const sentences = text.match(/[^。!?！?\n]+[。!?！?\n]?/g) ?? [text];
  let buf: string[] = [];
  let bufLen = 0;

  const flush = () => {
    if (buf.length) {
      segments.push(buf.join(""));
      buf = [];
      bufLen = 0;
    }
  };

  for (const sentence of sentences) {
    const sChars = [...sentence];
    if (sChars.length > threshold) {
      flush();
      for (let i = 0; i < sChars.length; i += threshold) {
        segments.push(sChars.slice(i, i + threshold).join(""));
      }
      continue;
    }
    if (bufLen + sChars.length > threshold) flush();
    buf.push(sentence);
    bufLen += sChars.length;
  }
  flush();
  return segments;
}

/** 走限流发一条原始文本(不再切分)。保持原有 errcode 处理。 */
async function postText(webhook: string, text: string, perMin: number): Promise<void> {
  await acquire(perMin);

  const res = await fetch(webhook, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ msgtype: "text", text: { content: text } }),
  });

  if (!res.ok) {
    throw new Error(`wecom webhook HTTP ${res.status} ${res.statusText}`);
  }

  const body = (await res.json()) as { errcode?: number; errmsg?: string };
  if (body.errcode && body.errcode !== 0) {
    throw new Error(`wecom webhook errcode ${body.errcode}: ${body.errmsg ?? "unknown"}`);
  }
}

/**
 * 向企微群机器人 Webhook 发送一条文本消息。
 * 内部按生效设置做限流与长消息处理;长消息切成多条时,每条仍各自走限流。
 * @param webhook 群机器人 Webhook 完整地址
 * @param text 文本内容
 */
export async function sendText(webhook: string, text: string): Promise<void> {
  const settings: Settings = await loadSettings();
  const perMin = settings.rate_limit_per_min;

  const overLong = [...text].length > settings.long_message_threshold;
  if (!overLong) {
    await postText(webhook, text, perMin);
    return;
  }

  let mode = settings.long_message_mode;
  if (mode === "image") {
    console.warn("[wecom-bot webhook] long_message_mode=image 暂未实现 t2i,回退 segment");
    mode = "segment";
  }
  if (mode === "none") {
    await postText(webhook, text, perMin);
    return;
  }

  // segment
  for (const seg of splitText(text, settings.long_message_threshold)) {
    await postText(webhook, seg, perMin);
  }
}
