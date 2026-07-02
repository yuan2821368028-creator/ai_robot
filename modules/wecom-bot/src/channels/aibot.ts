/**
 * 企微官方「智能机器人」长连接客户端(从 AstrBot wecom_ai_bot 协议移植)。
 * 纯 WS + JSON(长连接不加密):subscribe(bot_id+secret) → 收 aibot_msg_callback(被@消息)
 * → onMessage 回调出回复 → aibot_respond_msg 流式回写。断线指数退避重连(1→30s),心跳 ping。
 * 收 = 官方被@;发 = 官方流式气泡。与 webhook(主动推)、解密(读全量)三路互补。
 */
import { createDecipheriv, randomUUID } from "node:crypto";

import sharp from "sharp";
import { ProxyAgent } from "undici";
import { WebSocket } from "ws";

import { loadSettings } from "../core/settings.js";

const DEFAULT_WS_URL = "wss://openws.work.weixin.qq.com";

const IMAGE_READ_FAIL_REPLY = "我收到图片了，但当前图片链接无法读取，麻烦重新发一下，或者直接把关键报错文字贴出来。";
const IMAGE_NO_URL_REPLY = "我收到图片了，但当前回调里没有可直接解析的图片链接，麻烦重新发一下，或者补充关键报错文字。";
const IMAGE_TOO_LARGE_REPLY = "我收到图片了，但图片较大，当前无法稳定解析。建议只截取关键报错区域重新发送，或者直接贴出关键报错文字。";
const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const MODEL_IMAGE_TARGET_BYTES = 3 * 1024 * 1024;
const MODEL_IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const MODEL_IMAGE_MAX_EDGE = 2048;
const MODEL_IMAGE_MAX_PIXELS = 6_000_000;
const MIN_VISION_TIMEOUT_MS = 90_000;
const MAX_MIXED_IMAGES = 3;
const SUPPORTED_IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/gif", "image/webp"]);

function isHttpUrl(value: unknown): value is string {
  return typeof value === "string" && /^https?:\/\//i.test(value);
}

function maskUrl(value: string): string {
  if (value.length <= 24) return value;
  return `${value.slice(0, 12)}...${value.slice(-8)}`;
}

function trimText(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function isRecord(value: unknown): value is Record<string, any> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function resolveVisionTimeoutMs(configuredMs: number): number {
  return Math.max(configuredMs > 0 ? configuredMs : 30_000, MIN_VISION_TIMEOUT_MS);
}

interface ImageCandidate {
  url: string;
  aesKey: string;
  raw: string;
}

function collectMixedImageCandidates(value: unknown, out: ImageCandidate[] = []): ImageCandidate[] {
  if (Array.isArray(value)) {
    for (const item of value) collectMixedImageCandidates(item, out);
    return out;
  }
  if (!isRecord(value)) return out;

  if (isRecord(value.image)) {
    const url = trimText(value.image.url) || trimText(value.image.image_url);
    const mediaId = trimText(value.image.media_id);
    out.push({
      url,
      aesKey: trimText(value.image.aeskey),
      raw: url || mediaId,
    });
  }

  if (value.msgtype === "image" || value.type === "image") {
    const url = trimText(value.url) || trimText(value.image_url);
    const mediaId = trimText(value.media_id);
    out.push({
      url,
      aesKey: trimText(value.aeskey),
      raw: url || mediaId,
    });
  }

  for (const child of Object.values(value)) collectMixedImageCandidates(child, out);
  return out;
}

function extractImageSource(body: Record<string, any>): ImageCandidate {
  const topUrl = trimText(body.image?.url) || trimText(body.image?.image_url);
  const topMediaId = trimText(body.image?.media_id) || trimText(body.media_id);
  const candidates: ImageCandidate[] = [
    {
      url: topUrl,
      aesKey: trimText(body.image?.aeskey),
      raw: topUrl || topMediaId,
    },
    ...collectMixedImageCandidates(body.mixed),
  ];

  const encryptedUrl = candidates.find((candidate) => isHttpUrl(candidate.url) && candidate.aesKey);
  if (encryptedUrl) return encryptedUrl;

  const plainUrl = candidates.find((candidate) => isHttpUrl(candidate.url));
  if (plainUrl) return plainUrl;

  for (const candidate of candidates) {
    if (candidate.raw) return candidate;
  }
  return { url: "", aesKey: "", raw: "" };
}

function extractImageSources(body: Record<string, any>, limit = MAX_MIXED_IMAGES): ImageCandidate[] {
  const topUrl = trimText(body.image?.url) || trimText(body.image?.image_url);
  const topMediaId = trimText(body.image?.media_id) || trimText(body.media_id);
  const candidates: ImageCandidate[] = [
    {
      url: topUrl,
      aesKey: trimText(body.image?.aeskey),
      raw: topUrl || topMediaId,
    },
    ...collectMixedImageCandidates(body.mixed),
  ];
  const seen = new Set<string>();
  const ordered = [
    ...candidates.filter((candidate) => isHttpUrl(candidate.url) && candidate.aesKey),
    ...candidates.filter((candidate) => isHttpUrl(candidate.url) && !candidate.aesKey),
    ...candidates.filter((candidate) => !isHttpUrl(candidate.url) && candidate.raw),
  ];
  const out: ImageCandidate[] = [];
  for (const candidate of ordered) {
    const key = candidate.url || candidate.raw;
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(candidate);
    if (out.length >= limit) break;
  }
  return out;
}

function extractImageCandidate(body: Record<string, any>): string {
  const source = extractImageSource(body);
  return source.url || source.raw;
}

function collectMixedText(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectMixedText(item, out);
    return out;
  }
  if (!isRecord(value)) return out;

  for (const key of ["content", "text", "caption", "plain_text"]) {
    const text = trimText(value[key]);
    if (text) out.push(text);
  }
  if (isRecord(value.text)) {
    const text = trimText(value.text.content);
    if (text) out.push(text);
  }
  for (const child of Object.values(value)) collectMixedText(child, out);
  return out;
}

function extractTextContent(body: Record<string, any>): string {
  const candidates = [
    body.text?.content,
    body.image?.content,
    body.image?.caption,
    body.caption,
    body.content,
    ...collectMixedText(body.mixed),
  ];
  for (const candidate of candidates) {
    const text = trimText(candidate);
    if (text) return text;
  }
  return "";
}

function collectMixedTypes(value: unknown, out: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) collectMixedTypes(item, out);
    return out;
  }
  if (!isRecord(value)) return out;

  const type = trimText(value.msgtype) || trimText(value.type);
  if (type) out.push(type);
  for (const child of Object.values(value)) collectMixedTypes(child, out);
  return out;
}

function logNonTextProbe(body: Record<string, any>): void {
  const source = extractImageSource(body);
  console.log(
    "[aibot][非文本回调摘要]",
    JSON.stringify({
      msgtype: body.msgtype ?? "",
      msgid: body.msgid ?? "",
      chatid: body.chatid ?? "",
      bodyKeys: Object.keys(body),
      imageKeys: body.image ? Object.keys(body.image) : [],
      mixedKeys: isRecord(body.mixed) ? Object.keys(body.mixed) : [],
      mixedTypes: [...new Set(collectMixedTypes(body.mixed))].slice(0, 8),
      imageCandidate: source.url ? maskUrl(source.url) : source.raw ? "(non-url)" : "",
      aeskeyPresent: Boolean(source.aesKey),
      aeskeyLength: source.aesKey ? source.aesKey.length : undefined,
    }),
  );
}

function firstBytesHex(bytes: Buffer<ArrayBufferLike>, count = 16): string {
  return [...bytes.subarray(0, Math.min(bytes.length, count))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join(" ");
}

function detectImageMime(bytes: Buffer<ArrayBufferLike>): string {
  if (bytes.byteLength >= 8 &&
      bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
      bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) {
    return "image/png";
  }
  if (bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.byteLength >= 6) {
    const head6 = bytes.subarray(0, 6).toString("ascii");
    if (head6 === "GIF87a" || head6 === "GIF89a") return "image/gif";
  }
  if (bytes.byteLength >= 12 &&
      bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
      bytes.subarray(8, 12).toString("ascii") === "WEBP") {
    return "image/webp";
  }
  return "";
}

function sharpFormatToMime(format?: string): string {
  switch (format) {
    case "jpeg":
    case "jpg":
      return "image/jpeg";
    case "png":
      return "image/png";
    case "webp":
      return "image/webp";
    case "gif":
      return "image/gif";
    default:
      return "";
  }
}

function decryptWecomFile(encryptedBytes: Buffer<ArrayBufferLike>, aesKey: string): Buffer<ArrayBufferLike> {
  if (!encryptedBytes.byteLength) throw new Error("图片密文为空");
  const key = Buffer.from(aesKey, "base64");
  if (key.byteLength !== 32) throw new Error(`图片 aeskey 长度异常: ${key.byteLength} bytes`);

  const decipher = createDecipheriv("aes-256-cbc", key, key.subarray(0, 16));
  decipher.setAutoPadding(false);
  const decrypted = Buffer.concat([decipher.update(encryptedBytes), decipher.final()]);
  const padLen = decrypted[decrypted.byteLength - 1];
  if (!padLen || padLen < 1 || padLen > 32 || padLen > decrypted.byteLength) {
    throw new Error(`图片 PKCS#7 padding 异常: ${padLen}`);
  }
  for (let i = decrypted.byteLength - padLen; i < decrypted.byteLength; i += 1) {
    if (decrypted[i] !== padLen) throw new Error("图片 PKCS#7 padding 不一致");
  }
  return decrypted.subarray(0, decrypted.byteLength - padLen);
}

async function normalizeImageForVision(
  bytes: Buffer<ArrayBufferLike>,
  mime: string,
): Promise<{ bytes: Buffer<ArrayBufferLike>; mime: string }> {
  const input = sharp(bytes, { animated: false, limitInputPixels: false });
  const metadata = await input.metadata();
  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  const pixels = width * height;
  const originalMime = sharpFormatToMime(metadata.format) || mime;
  const needsResize = Math.max(width, height) > MODEL_IMAGE_MAX_EDGE || pixels > MODEL_IMAGE_MAX_PIXELS;
  const needsReencode = bytes.byteLength > MODEL_IMAGE_TARGET_BYTES;

  if (!needsResize && !needsReencode) {
    console.log(
      "[aibot][图片标准化]",
      JSON.stringify({
        originalMime,
        originalBytes: bytes.byteLength,
        originalWidth: width || undefined,
        originalHeight: height || undefined,
        outputMime: originalMime,
        outputBytes: bytes.byteLength,
        outputWidth: width || undefined,
        outputHeight: height || undefined,
        resized: false,
        reencoded: false,
      }),
    );
    return { bytes, mime: originalMime };
  }

  let pipeline = sharp(bytes, { animated: false, limitInputPixels: false }).rotate();
  if (needsResize) {
    pipeline = pipeline.resize({
      width: MODEL_IMAGE_MAX_EDGE,
      height: MODEL_IMAGE_MAX_EDGE,
      fit: "inside",
      withoutEnlargement: true,
    });
  }

  let output = await pipeline
    .jpeg({ quality: 82, mozjpeg: true, chromaSubsampling: "4:4:4" })
    .toBuffer({ resolveWithObject: true });

  if (output.data.byteLength > MODEL_IMAGE_MAX_BYTES) {
    output = await sharp(bytes, { animated: false, limitInputPixels: false })
      .rotate()
      .resize({
        width: 1600,
        height: 1600,
        fit: "inside",
        withoutEnlargement: true,
      })
      .jpeg({ quality: 76, mozjpeg: true, chromaSubsampling: "4:4:4" })
      .toBuffer({ resolveWithObject: true });
  }

  const outputBytes: Buffer<ArrayBufferLike> = output.data;
  const outputMime = sharpFormatToMime(output.info.format) || "image/jpeg";
  console.log(
    "[aibot][图片标准化]",
    JSON.stringify({
      originalMime,
      originalBytes: bytes.byteLength,
      originalWidth: width || undefined,
      originalHeight: height || undefined,
      outputMime,
      outputBytes: outputBytes.byteLength,
      outputWidth: output.info.width,
      outputHeight: output.info.height,
      resized: needsResize,
      reencoded: true,
    }),
  );

  if (outputBytes.byteLength > MODEL_IMAGE_MAX_BYTES) {
    throw new Error(`图片标准化后仍过大 ${outputBytes.byteLength} bytes`);
  }
  return { bytes: outputBytes, mime: outputMime };
}

async function fetchImageAsDataUrl(
  imageUrl: string,
  timeoutMs: number,
  dispatcher?: ProxyAgent,
  aesKey?: string,
): Promise<string> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  try {
    const res = await fetch(imageUrl, {
      signal: ac.signal,
      ...(dispatcher ? { dispatcher } : {}),
    } as RequestInit & { dispatcher?: ProxyAgent });
    const contentType = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
    const contentLength = Number(res.headers.get("content-length") ?? "0");
    console.log(
      "[aibot][图片URL预取]",
      JSON.stringify({
        status: res.status,
        contentType,
        contentLength: contentLength || undefined,
      }),
    );

    if (!res.ok) throw new Error(`图片URL ${res.status} ${res.statusText}`);
    if (contentLength > MAX_IMAGE_BYTES) throw new Error(`图片过大 ${contentLength} bytes`);

    let bytes: Buffer<ArrayBufferLike> = Buffer.from(await res.arrayBuffer());
    if (bytes.byteLength > MAX_IMAGE_BYTES) throw new Error(`图片过大 ${bytes.byteLength} bytes`);

    if (aesKey) {
      const encryptedLength = bytes.byteLength;
      bytes = decryptWecomFile(bytes, aesKey);
      if (bytes.byteLength > MAX_IMAGE_BYTES) throw new Error(`图片过大 ${bytes.byteLength} bytes`);
      console.log(
        "[aibot][图片解密]",
        JSON.stringify({
          aeskeyPresent: true,
          aeskeyLength: aesKey.length,
          encryptedBytes: encryptedLength,
          decryptedBytes: bytes.byteLength,
        }),
      );
    }

    let mime = contentType;
    if (aesKey) mime = detectImageMime(bytes);
    if (!SUPPORTED_IMAGE_TYPES.has(mime)) {
      if (mime === "application/octet-stream" || !mime) {
        mime = detectImageMime(bytes);
        console.log(
          "[aibot][图片MIME探测]",
          JSON.stringify({
            headerContentType: contentType || "(empty)",
            detectedMime: mime || "(unknown)",
          }),
        );
        if (!mime) {
          console.log(
            "[aibot][图片头探针]",
            JSON.stringify({
              first16: firstBytesHex(bytes),
            }),
          );
        }
      }
      if (!SUPPORTED_IMAGE_TYPES.has(mime)) {
        throw new Error(`图片URL content-type=${contentType || "(empty)"}`);
      }
    }
    if (aesKey) {
      console.log(
        "[aibot][图片解密结果]",
        JSON.stringify({
          detectedMime: mime,
          bytes: bytes.byteLength,
        }),
      );
    }

    const normalized = await normalizeImageForVision(bytes, mime);
    return `data:${normalized.mime};base64,${normalized.bytes.toString("base64")}`;
  } finally {
    clearTimeout(timer);
  }
}

async function visionChat(imageUrl: string, userText: string): Promise<string> {
  const settings = await loadSettings();
  const timeoutMs = resolveVisionTimeoutMs(settings.tool_call_timeout_ms);
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  const dispatcher = settings.http_proxy ? new ProxyAgent(settings.http_proxy) : undefined;
  const prompt = userText
    ? `请结合用户附言分析图片：${userText}\n请只基于图片内容和用户附言判断，不要声称你查询了后台系统、数据库、ERP 或任何外部工具。如果看不清或无法确定，请明确说不确定，并给出下一步建议。优先用简洁中文说明：1）截图中看到的现象；2）可能原因；3）下一步排查建议。控制在 3 段以内。`
    : "请识别这张图片的主要内容；如果是系统截图，优先提取关键错误信息，并用简洁中文给出下一步排查建议。请不要声称你查询了后台系统、数据库、ERP 或任何外部工具。如果看不清或无法确定，请明确说不确定，并给出下一步建议。控制在 3 段以内。";

  try {
    console.log(
      "[aibot][图片送模型]",
      JSON.stringify({
        source: imageUrl.startsWith("data:") ? "data_url" : "url",
        payloadChars: imageUrl.startsWith("data:") ? imageUrl.length : undefined,
        timeoutMs,
      }),
    );
    const res = await fetch(`${settings.llm_base_url}/chat/completions`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        authorization: `Bearer ${settings.llm_api_key}`,
      },
      signal: ac.signal,
      body: JSON.stringify({
        model: settings.llm_model,
        messages: [
          {
            role: "user",
            content: [
              { type: "text", text: prompt },
              { type: "image_url", image_url: { url: imageUrl } },
            ],
          },
        ],
        max_tokens: 1000,
      }),
      ...(dispatcher ? { dispatcher } : {}),
    } as RequestInit & { dispatcher?: ProxyAgent });

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(`视觉模型 ${res.status} ${res.statusText}: ${detail.slice(0, 200)}`);
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string | null } }>;
    };
    return data.choices?.[0]?.message?.content?.trim() || "";
  } finally {
    clearTimeout(timer);
  }
}

async function visionChatWithPreview(
  imageUrl: string,
  userText: string,
  aesKey?: string,
): Promise<{ reply: string; previewDataUrl?: string }> {
  const settings = await loadSettings();
  const timeoutMs = resolveVisionTimeoutMs(settings.tool_call_timeout_ms);
  const dispatcher = settings.http_proxy ? new ProxyAgent(settings.http_proxy) : undefined;
  try {
    const previewDataUrl = await fetchImageAsDataUrl(imageUrl, timeoutMs, dispatcher, aesKey);
    return { reply: await visionChat(previewDataUrl, userText), previewDataUrl };
  } catch (err) {
    if (aesKey) throw err;
    return { reply: await visionChatWithFallback(imageUrl, userText) };
  }
}

async function visionChatWithFallback(imageUrl: string, userText: string, aesKey?: string): Promise<string> {
  if (aesKey) {
    const settings = await loadSettings();
    const timeoutMs = resolveVisionTimeoutMs(settings.tool_call_timeout_ms);
    const dispatcher = settings.http_proxy ? new ProxyAgent(settings.http_proxy) : undefined;
    const dataUrl = await fetchImageAsDataUrl(imageUrl, timeoutMs, dispatcher, aesKey);
    return visionChat(dataUrl, userText);
  }

  try {
    return await visionChat(imageUrl, userText);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    if (!message.includes("valid image") && !message.includes("supported image formats")) throw err;

    const settings = await loadSettings();
    const timeoutMs = resolveVisionTimeoutMs(settings.tool_call_timeout_ms);
    const dispatcher = settings.http_proxy ? new ProxyAgent(settings.http_proxy) : undefined;
    const dataUrl = await fetchImageAsDataUrl(imageUrl, timeoutMs, dispatcher);
    return visionChat(dataUrl, userText);
  }
}

export interface InboundImageItem {
  url?: string | null;
  summary?: string | null;
  previewDataUrl?: string | null;
}

export interface InboundMsg {
  /** 群聊 chatid(单聊为空) */
  groupId: string;
  /** "group" | "single" */
  chatType: string;
  senderId: string;
  text: string;
  msgtype?: "image" | "mixed" | "text";
  hasImage?: boolean;
  imageUrl?: string;
  imageSummary?: string;
  imagePreviewDataUrl?: string;
  images?: InboundImageItem[];
}

export interface AiBotOptions {
  botId: string;
  secret: string;
  wsUrl?: string;
  heartbeatSec?: number;
  /** 图片消息临时热通道;默认直调视觉 LLM,测试时可注入假实现避免外部请求。 */
  visionMessage?: (imageUrl: string, userText: string, aesKey?: string) => Promise<string>;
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
    if (!id) return;

    // 排重:企微可能重复回调同一条消息(msgid 唯一),不拦就会重复回复。同步加入,先到先处理。
    const msgid = typeof body.msgid === "string" ? body.msgid : "";
    if (msgid) {
      if (this.seenMsgIds.has(msgid)) return;
      this.seenMsgIds.add(msgid);
      if (this.seenMsgIds.size > 1000) {
        for (const m of [...this.seenMsgIds].slice(0, 500)) this.seenMsgIds.delete(m);
      }
    }

    if (body.msgtype && body.msgtype !== "text") logNonTextProbe(body);

    const msg: InboundMsg = {
      groupId: body.chattype === "group" ? (body.chatid ?? "") : "",
      chatType: body.chattype ?? "",
      senderId: body.from?.userid ?? "",
      text: extractTextContent(body),
    };

    if (body.msgtype === "image" || body.msgtype === "mixed") {
      const imageSources = extractImageSources(body);
      const msgtype = body.msgtype === "mixed" ? "mixed" : "image";

      if (!imageSources.some((source) => isHttpUrl(source.url))) {
        const handled = await this.opts.onMessage({
          ...msg,
          msgtype,
          hasImage: true,
          imageSummary: IMAGE_NO_URL_REPLY,
        });
        await this.reply(id, msg, handled?.trim() || IMAGE_NO_URL_REPLY);
        return;
      }

      const images: InboundImageItem[] = [];
      for (const [idx, imageSource] of imageSources.entries()) {
        const imageUrl = isHttpUrl(imageSource.url) ? imageSource.url : "";
        if (!imageUrl) continue;
        let content = IMAGE_READ_FAIL_REPLY;
        let imagePreviewDataUrl: string | undefined;
        try {
          if (this.opts.visionMessage) {
            const reply = await this.opts.visionMessage(imageUrl, msg.text, imageSource.aesKey || undefined);
            content = reply.trim() || IMAGE_READ_FAIL_REPLY;
          } else {
            const analyzed = await visionChatWithPreview(imageUrl, msg.text, imageSource.aesKey || undefined);
            content = analyzed.reply.trim() || IMAGE_READ_FAIL_REPLY;
            imagePreviewDataUrl = analyzed.previewDataUrl;
          }
          console.log("[aibot] 图片解析完成", `#${idx + 1} ${content.length}字`);
        } catch (e) {
          const message = e instanceof Error ? e.message : String(e);
          console.error("[aibot] 图片解析失败:", message);
          content = message.includes("图片标准化后仍过大") ? IMAGE_TOO_LARGE_REPLY : IMAGE_READ_FAIL_REPLY;
        }
        images.push({ url: imageUrl, summary: content, previewDataUrl: imagePreviewDataUrl });
      }

      const firstImage = images[0];
      const content = images.length > 1
        ? images.map((image, idx) => `图片 ${idx + 1}：${image.summary || IMAGE_READ_FAIL_REPLY}`).join("\\n\\n")
        : firstImage?.summary || IMAGE_READ_FAIL_REPLY;
      const handled = await this.opts.onMessage({
        ...msg,
        msgtype,
        hasImage: true,
        imageUrl: firstImage?.url ?? undefined,
        imageSummary: content,
        imagePreviewDataUrl: firstImage?.previewDataUrl ?? undefined,
        images,
      });
      await this.reply(id, msg, handled?.trim() || content);
      return;
    }

    if (body.msgtype !== "text") return; // 其他非文本消息暂只保留脱敏探针。

    try {
      const reply = await this.opts.onMessage({ ...msg, msgtype: "text" });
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
