/**
 * 日报生成:解密读取某群当日消息 → 解析发送者名 → 调 LLM 汇总 → 返回报告文本。
 * 复用 reader.gatherDay 与 agent/llm.chat。从 Python wxbot/summary/daily.py 1:1 移植
 * (stats / prompt / ━ 模板的全角半角标点逐字保留)。
 */
import type { Group, UnifiedMessage } from "../types.js";
import { gatherDay } from "../decrypt/reader.js";
import { chat } from "../agent/llm.js";

/** CST = UTC+8,硬编码(企微 send_time 为本地时区切日依据)。 */
const CST_OFFSET_MS = 8 * 60 * 60 * 1000;

/** LLM system prompt(逐字移植,含全角标点与 ━ U+2501)。 */
const SYSTEM = [
  "你是群聊日报助手。根据某群一天的聊天记录,提炼当天的讨论主题。严格按下面格式用中文输出,不要任何额外说明、不要寒暄：",
  "",
  "━━━━━ 今日话题 ━━━━━",
  "· 主题：一句话概括",
  "(3-5 条;聚焦实质内容,忽略「收到/好的/在吗」这类寒暄)",
  "",
  "━━━━━ 一句话总结 ━━━━━",
  "(一行,概括全天主线)",
].join("\n");

const MAX_TRANSCRIPT_CHARS = 8000;

/** 码点数(匹配 Python str len/切片语义,补充平面字符算 1)。 */
function codePointLen(s: string): number {
  let n = 0;
  for (const _ of s) n += 1;
  return n;
}

/** 取前 n 个码点(匹配 Python s[:n])。 */
function codePointSlice(s: string, n: number): string {
  let out = "";
  let i = 0;
  for (const ch of s) {
    if (i >= n) break;
    out += ch;
    i += 1;
  }
  return out;
}

/** ts(epoch ms)→ CST 的 {hm:"HH:MM", hour:0-23}。 */
function cstParts(ts: number): { hm: string; hour: number } {
  const d = new Date(ts + CST_OFFSET_MS);
  const hour = d.getUTCHours();
  const minute = d.getUTCMinutes();
  const hm = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
  return { hm, hour };
}

interface Stats {
  count: number;
  participants: number;
  /** (hour, count);无消息为 (null, 0)。 */
  peakHour: [number | null, number];
  /** 发言数 top-5:(name, count, 该人最长一条 text)。 */
  stars: Array<[string, number, string]>;
}

/**
 * compute_stats 移植。
 * Counter.most_common 语义:计数降序;计数相同按首次插入顺序(用 Map 保插入序 + stable sort)。
 */
function computeStats(messages: UnifiedMessage[]): Stats {
  const bySender = new Map<string, number>();
  const byHour = new Map<number, number>();
  const longest = new Map<string, string>();

  for (const m of messages) {
    bySender.set(m.senderName, (bySender.get(m.senderName) ?? 0) + 1);
    const { hour } = cstParts(m.ts);
    byHour.set(hour, (byHour.get(hour) ?? 0) + 1);
    const prev = longest.get(m.senderName) ?? "";
    if (codePointLen(m.text) > codePointLen(prev)) longest.set(m.senderName, m.text);
  }

  let peakHour: [number | null, number] = [null, 0];
  for (const [hour, cnt] of byHour) {
    if (cnt > peakHour[1]) peakHour = [hour, cnt];
  }

  const stars = [...bySender.entries()]
    .map(([name, cnt], idx) => ({ name, cnt, idx }))
    .sort((a, b) => (b.cnt - a.cnt) || (a.idx - b.idx))
    .slice(0, 5)
    .map(({ name, cnt }): [string, number, string] => [name, cnt, longest.get(name) ?? ""]);

  return { count: messages.length, participants: bySender.size, peakHour, stars };
}

/** build_prompt 移植:返回拼好的 user 消息(system 为常量)。 */
function buildUserPrompt(groupName: string, day: string, messages: UnifiedMessage[]): string {
  const lines: string[] = [];
  for (const m of messages) {
    if (!m.text) continue; // 跳过空 text
    const { hm } = cstParts(m.ts);
    lines.push(`[${hm}] ${m.senderName}: ${m.text}`);
  }

  const kept: string[] = [];
  let total = 0;
  let note = "";
  for (let i = lines.length - 1; i >= 0; i--) {
    const line = lines[i]!;
    total += codePointLen(line) + 1;
    if (total > MAX_TRANSCRIPT_CHARS) {
      note = `(消息较多,仅取最近 ${kept.length}/${lines.length} 条)\n`;
      break;
    }
    kept.push(line);
  }
  const transcript = kept.reverse().join("\n"); // 恢复时间正序

  return `群:${groupName}\n日期:${day}\n${note}聊天记录:\n${transcript}`;
}

/** render_report 移植(━ 模板,标点全角/半角混用 1:1)。 */
function renderReport(groupName: string, day: string, stats: Stats, topics: string): string {
  const [hour, cnt] = stats.peakHour;
  const peak =
    hour !== null
      ? `${String(hour).padStart(2, "0")}:00–${String((hour + 1) % 24).padStart(2, "0")}:00（${cnt} 条）`
      : "—";

  const lines: string[] = [
    `【${groupName}】日报 · ${day}`,
    "",
    "━━━━━ 活跃概览 ━━━━━",
    `今日发言 ${stats.count} 条，参与 ${stats.participants} 人`,
    `高峰时段：${peak}`,
    "",
    "━━━━━ 活跃之星 ━━━━━",
  ];

  stats.stars.forEach(([name, c, quote], i) => {
    let q = quote.trim().replace(/\n/g, " ");
    if (codePointLen(q) > 18) q = codePointSlice(q, 18) + "…";
    lines.push(`${i + 1}. ${name} — ${c} 条` + (q ? ` —「${q}」` : ""));
  });

  lines.push("", topics.trim());
  return lines.join("\n");
}

/**
 * 为某群生成某日日报。
 * @param dataDir 含 message.db/user.db 的目录
 * @param keyHex 解密 key hex
 * @param group 群配置(name 用于标题与 prompt)
 * @param day 日期 YYYY-MM-DD
 * @returns 日报文本;当日无消息返回 null
 */
export async function generateDaily(
  dataDir: string,
  keyHex: string,
  group: Group,
  day: string,
): Promise<string | null> {
  const messages = await gatherDay(dataDir, keyHex, group.id, day);
  if (messages.length === 0) return null;

  const groupName = group.name ?? group.id;
  const user = buildUserPrompt(groupName, day, messages);
  const { text } = await chat([
    { role: "system", content: SYSTEM },
    { role: "user", content: user },
  ]);
  const topics = text ?? "";

  return renderReport(groupName, day, computeStats(messages), topics);
}
