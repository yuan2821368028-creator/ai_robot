/**
 * 解密 + 读层:把解密后的 sqlite 行归一成 UnifiedMessage。
 * 上层(日报 / 轮询)只调这里,不直接接触 wxsqlite。依赖 wxsqlite.ts 的 decryptDb。
 *
 * message.db → 表 message_table(message_id, conversation_id, sender_id, content, content_type, send_time)。
 * user.db    → 表 user_table(id, name)。content_type 文本过滤集合 = (0, 2)。时区 CST = UTC+8。
 */
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, writeFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { UnifiedMessage } from "../types.js";
import { decryptDb, decryptDbWithWal } from "./wxsqlite.js";
import { locateVoiceSilk } from "./voice.js";

const CST_OFFSET_MS = 8 * 3600 * 1000;
// 控制字符:保留 \t(09) 和 \n(0a);0b-1f / 00-08 / 7f 当分隔符切。
const BAD = /[\x00-\x08\x0b-\x1f\x7f]+/;
const LSTRIP_CHARS = new Set("~`$%^&*+=<>|\\/ ".split(""));

/** 把解密后的库写临时文件,用 node:sqlite 打开,回调内查询,结束清理临时文件。 */
function withDecryptedDb<T>(dataDir: string, keyHex: string, name: string, fn: (db: DatabaseSync) => T): T {
  const dir = mkdtempSync(join(tmpdir(), "wecom-"));
  const dst = join(dir, `${name}.dec`);
  try {
    // 企微 5.0 用 WAL:新消息先进 WAL、checkpoint 极稀疏。有 WAL 就合并读(否则只读主库会滞后十几分钟)。
    const dbPath = join(dataDir, name);
    const walPath = `${dbPath}-wal`;
    const buf = existsSync(walPath)
      ? decryptDbWithWal(keyHex, dbPath, walPath)
      : decryptDb(keyHex, dbPath);
    writeFileSync(dst, buf);
    const db = new DatabaseSync(dst, { readOnly: true });
    try {
      return fn(db);
    } finally {
      db.close();
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/** UTF-8 解码,丢弃非法字节(匹配 Python decode("utf-8","ignore"))。 */
function decodeUtf8Ignore(buf: Buffer): string {
  return new TextDecoder("utf-8", { fatal: false }).decode(buf).replace(/�/g, "");
}

/** lstrip(LSTRIP_CHARS):剥离前导杂符(码点语义)。 */
function lstripChars(s: string): string {
  const cps = [...s];
  let i = 0;
  while (i < cps.length && LSTRIP_CHARS.has(cps[i]!)) i++;
  return cps.slice(i).join("");
}

/** protobuf content → 最长可打印串。reader._clean 语义(含 lstrip + whitespace collapse)。 */
function clean(content: unknown): string {
  if (!(content instanceof Uint8Array)) return String(content ?? "");
  const decoded = decodeUtf8Ignore(Buffer.from(content));
  const runs = decoded
    .split(BAD)
    .map((r) => r.trim())
    .filter((r) => r.length > 0);
  if (runs.length === 0) return "";
  let s = runs.reduce((a, b) => (b.length > a.length ? b : a));
  s = s.replace(/\n/g, " ").replace(/\t/g, " ");
  return lstripChars(s).replace(/\s+/g, " ").trim();
}

/** Unix 秒 → CST(UTC+8)分解;getUTC* 作用在已偏移的 Date 上 = 取 CST 字段。 */
function cstParts(unixSec: number): { date: string; hm: string; hour: number } {
  const d = new Date(unixSec * 1000 + CST_OFFSET_MS);
  const y = d.getUTCFullYear();
  const mo = String(d.getUTCMonth() + 1).padStart(2, "0");
  const da = String(d.getUTCDate()).padStart(2, "0");
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  return { date: `${y}-${mo}-${da}`, hm: `${hh}:${mm}`, hour: d.getUTCHours() };
}

/**
 * 把发送者 id 批量解析为显示名(查 user.db / user_table)。
 * @returns senderId -> 显示名 映射(name 为空回退 id;查询出错返回 {})
 */
export async function resolveNames(
  dataDir: string,
  keyHex: string,
  senderIds: string[],
): Promise<Record<string, string>> {
  const ids = [...new Set(senderIds)];
  if (ids.length === 0) return {};
  try {
    return withDecryptedDb(dataDir, keyHex, "user.db", (db) => {
      const placeholders = ids.map(() => "?").join(", ");
      const stmt = db.prepare(`SELECT id, name FROM user_table WHERE id IN (${placeholders})`);
      stmt.setReadBigInts(true); // 企微 id 超 2^53,必须按 BigInt 读否则抛错
      const rows = stmt.all(...ids) as Array<{ id: unknown; name: unknown }>;
      const out: Record<string, string> = {};
      for (const r of rows) {
        const id = String(r.id);
        const name = r.name == null ? "" : String(r.name);
        out[id] = name || id;
      }
      return out;
    });
  } catch {
    return {};
  }
}

/**
 * 批量解析发送者 id → { 显示名, 手机号 }(查 user.db / user_table.name + .mobile)。
 * 名字唤醒按手机号认人用(企微本地库 account 字段为空,但 mobile 有值且唯一)。
 */
export async function resolveContacts(
  dataDir: string,
  keyHex: string,
  senderIds: string[],
): Promise<Record<string, { name: string; mobile: string }>> {
  const ids = [...new Set(senderIds)];
  if (ids.length === 0) return {};
  try {
    return withDecryptedDb(dataDir, keyHex, "user.db", (db) => {
      const placeholders = ids.map(() => "?").join(", ");
      const stmt = db.prepare(`SELECT id, name, mobile FROM user_table WHERE id IN (${placeholders})`);
      stmt.setReadBigInts(true);
      const rows = stmt.all(...ids) as Array<{ id: unknown; name: unknown; mobile: unknown }>;
      const out: Record<string, { name: string; mobile: string }> = {};
      for (const r of rows) {
        out[String(r.id)] = {
          name: r.name == null ? "" : String(r.name),
          mobile: r.mobile == null ? "" : String(r.mobile),
        };
      }
      return out;
    });
  } catch {
    return {};
  }
}

/**
 * 取某群某一天的全部消息(已解密、统一格式、按时间升序)。
 * @param day 日期 YYYY-MM-DD(按 CST 切日)
 */
export async function gatherDay(
  dataDir: string,
  keyHex: string,
  groupId: string,
  day: string,
): Promise<UnifiedMessage[]> {
  type Row = { sender_id: unknown; send_time: unknown; content: unknown };
  const rows = withDecryptedDb(dataDir, keyHex, "message.db", (db) => {
    const stmt = db.prepare(
      "SELECT sender_id, send_time, content FROM message_table " +
        "WHERE conversation_id = ? AND content_type IN (0, 2) ORDER BY send_time",
    );
    stmt.setReadBigInts(true); // sender_id 等超 2^53,按 BigInt 读
    return stmt.all(groupId) as Row[];
  });

  const msgs: Array<UnifiedMessage & { senderId: string }> = [];
  const ids = new Set<string>();
  for (const r of rows) {
    const sendTime = Number(r.send_time);
    const { date } = cstParts(sendTime);
    if (date !== day) continue;
    const senderId = String(r.sender_id);
    ids.add(senderId);
    msgs.push({
      groupId,
      senderId,
      senderName: senderId, // 占位,下面 resolveNames 回填
      text: clean(r.content),
      ts: sendTime * 1000,
    });
  }

  const names = await resolveNames(dataDir, keyHex, [...ids]);
  for (const m of msgs) {
    m.senderName = names[m.senderId] ?? m.senderId;
  }
  return msgs;
}

/**
 * 增量轮询:取 message.db 中 message_id > lastId 的新消息(按 message_id 单调游标)。
 * @returns rows(新消息,统一格式) + lastId(本批最大 message_id)
 */
export async function pollNew(
  dataDir: string,
  keyHex: string,
  lastId: bigint,
  allow: string[],
  ignore: string[],
): Promise<{ rows: UnifiedMessage[]; lastId: bigint }> {
  type Row = {
    message_id: unknown;
    conversation_id: unknown;
    sender_id: unknown;
    content: unknown;
    content_type: unknown;
    send_time: unknown;
  };
  // 0/2=文本,16=语音(content 是 protobuf,定位本机 SILK 缓存,文本由上层 ASR 回填)。
  const raw = withDecryptedDb(dataDir, keyHex, "message.db", (db) => {
    const stmt = db.prepare(
      "SELECT message_id, conversation_id, sender_id, content, content_type, send_time " +
        "FROM message_table WHERE message_id > ? AND content_type IN (0, 2, 16) ORDER BY message_id",
    );
    stmt.setReadBigInts(true); // message_id/sender_id 超 2^53,按 BigInt 读
    return stmt.all(lastId) as Row[];
  });

  const allowSet = new Set(allow);
  const ignoreSet = new Set(ignore);
  const rows: UnifiedMessage[] = [];
  let maxId = lastId;

  const idsByMsg: string[] = [];
  for (const r of raw) {
    const mid = r.message_id as bigint;
    if (mid > maxId) maxId = mid;
    const conv = String(r.conversation_id);
    if (allowSet.size > 0 && !allowSet.has(conv)) continue;
    if (ignoreSet.size > 0 && ignoreSet.has(conv)) continue;
    const senderId = String(r.sender_id);
    idsByMsg.push(senderId);
    const msg: UnifiedMessage = {
      groupId: conv,
      senderId,
      senderName: senderId,
      text: "",
      ts: Number(r.send_time) * 1000,
    };
    if (Number(r.content_type) === 16) {
      const buf = r.content instanceof Uint8Array ? Buffer.from(r.content) : Buffer.from(String(r.content ?? ""));
      const silk = locateVoiceSilk(dataDir, buf); // 未缓存则 null,上层跳过
      if (silk) msg.voiceSilkPath = silk;
    } else {
      msg.text = clean(r.content);
    }
    rows.push(msg);
  }

  const contacts = await resolveContacts(dataDir, keyHex, idsByMsg);
  for (const m of rows) {
    const c = contacts[m.senderId];
    m.senderName = c?.name || m.senderId;
    m.mobile = c?.mobile || "";
  }
  return { rows, lastId: maxId };
}
