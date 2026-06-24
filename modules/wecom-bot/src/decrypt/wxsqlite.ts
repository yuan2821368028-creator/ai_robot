/**
 * wxsqlite 整库解密(纯 Node 内置 crypto)。
 * 移植自企微 wxSQLite3 AES-128 codec(sqlite3mc 风格分页解密):
 * 用 hex key 派生每页 AES-128 key + IV,逐页 AES-128-CBC 解密,拼回标准明文 sqlite buffer
 * 供上层用普通 sqlite 读取(reader.ts)。无 HMAC、无 reserve:每页满 4096 字节全部参与解密。
 */
import crypto from "node:crypto";
import { readFileSync } from "node:fs";

const PAGE_SIZE = 4096;
const SQLITE_HEADER = Buffer.from("SQLite format 3\x00", "latin1"); // 16 bytes
const SALT = Buffer.from("sAlT", "latin1"); // 4 bytes

/** sqlite3mc LCG step。固定参数 a=52774,b=40692,c=3791,m=2147483399。所有中间值 < 2^53,Number 安全。 */
function modmult(s: number): number {
  const a = 52774;
  const b = 40692;
  const c = 3791;
  const m = 2147483399;
  const q = Math.floor(s / a);
  const r = b * (s - a * q) - c * q;
  return r < 0 ? r + m : r;
}

/** sqlite3mcGenerateInitialVector(): 4 次 LCG → 16 字节 LE uint32 → MD5 → 16-byte IV。 */
function genIv(pageNo: number): Buffer {
  let z = pageNo + 1;
  const init = Buffer.alloc(16);
  for (let i = 0; i < 4; i++) {
    z = modmult(z);
    init.writeUInt32LE(z >>> 0, i * 4);
  }
  return crypto.createHash("md5").update(init).digest();
}

/** MD5(rawKey(16) ++ pageNo_LE_uint32(4) ++ "sAlT"(4)) → 16-byte AES-128 key。 */
function pageKey(rawKey: Buffer, pageNo: number): Buffer {
  const pno = Buffer.alloc(4);
  pno.writeUInt32LE(pageNo >>> 0, 0);
  return crypto.createHash("md5").update(Buffer.concat([rawKey, pno, SALT])).digest();
}

/** AES-128-CBC,无 padding。 */
function decryptCbc(rawKey: Buffer, pageNo: number, data: Buffer): Buffer {
  const d = crypto.createDecipheriv("aes-128-cbc", pageKey(rawKey, pageNo), genIv(pageNo));
  d.setAutoPadding(false);
  return Buffer.concat([d.update(data), d.final()]);
}

/** page1 SQLite header fragment 校验探针。 */
function hasHeaderFragment(page: Buffer): boolean {
  if (page.length < 24) return false;
  // offset 16..17 = page size (big-endian), 1 → 65536
  let ps = (page[16]! << 8) | page[17]!;
  if (ps === 1) ps = 65536;
  const powerOfTwo = (ps & (ps - 1)) === 0;
  return (
    ps >= 512 &&
    ps <= 65536 &&
    powerOfTwo &&
    page[21] === 0x40 &&
    page[22] === 0x20 &&
    page[23] === 0x20
  );
}

/** 解一页 → 4096 字节。page1 走 header-fragment 特殊流程并做 key 校验。 */
function decryptPage(rawKey: Buffer, pageData: Buffer, pageNo: number): Buffer {
  if (pageData.length !== PAGE_SIZE) {
    throw new Error(`decryptPage: page must be ${PAGE_SIZE} bytes, got ${pageData.length}`);
  }
  const data = Buffer.from(pageData); // mutable copy

  if (pageNo === 1 && hasHeaderFragment(data)) {
    const frag = Buffer.from(data.subarray(16, 24)); // 保存 8 字节明文 header fragment
    data.copyWithin(16, 8, 16); // data[16:24] = data[8:16],使 offset16 起密文连续
    const dec = decryptCbc(rawKey, 1, data.subarray(16)); // 解 4080 字节
    dec.copy(data, 16);
    if (!data.subarray(16, 24).equals(frag)) {
      throw new Error("wecom key validation failed");
    }
    SQLITE_HEADER.copy(data, 0); // 还原 "SQLite format 3\x00"
    return data;
  }

  return decryptCbc(rawKey, pageNo, data);
}

/** 整库解密。page_no 1-based;末页不足 4096 用 \x00 右补齐。 */
function decryptRaw(rawKey: Buffer, raw: Buffer): Buffer {
  const nPages = Math.ceil(raw.length / PAGE_SIZE);
  const out: Buffer[] = [];
  for (let i = 1; i <= nPages; i++) {
    let page = raw.subarray((i - 1) * PAGE_SIZE, i * PAGE_SIZE);
    if (page.length === 0) break;
    if (page.length < PAGE_SIZE) {
      const padded = Buffer.alloc(PAGE_SIZE);
      page.copy(padded);
      page = padded;
    }
    out.push(decryptPage(rawKey, page, i));
  }
  return Buffer.concat(out);
}

/**
 * 解密整个 wxsqlite 库文件,返回明文 sqlite buffer。
 * @param keyHex 解密 key(hex 字符串,来自 WECOM_KEY_FILE)
 * @param srcPath 加密库文件绝对路径(message.db / user.db)
 * @returns 明文 sqlite 文件内容(可直接交给 sqlite 打开)
 */
export function decryptDb(keyHex: string, srcPath: string): Buffer {
  const rawKey = Buffer.from(keyHex.trim(), "hex");
  if (rawKey.length !== 16) {
    throw new Error(`decryptDb: key must be 16 bytes (32 hex chars), got ${rawKey.length}`);
  }
  return decryptRaw(rawKey, readFileSync(srcPath));
}

/**
 * 解密整库 + 合并 WAL(写前日志)。企微 5.0 把新消息先写 WAL、checkpoint 极稀疏,
 * 只读主库会滞后十几分钟。这里把 WAL 里"已提交"的帧解密后覆盖到主库页上,拿到最新状态。
 * WAL 帧内是"页在磁盘上的密文形态",与主库同一逐页方案(IV/key 由页号确定),故复用 decryptPage。
 * @returns 明文 sqlite buffer(主库 + WAL 合并到最后一个 commit)
 */
export function decryptDbWithWal(keyHex: string, dbPath: string, walPath: string): Buffer {
  const rawKey = Buffer.from(keyHex.trim(), "hex");
  if (rawKey.length !== 16) {
    throw new Error(`decryptDbWithWal: key must be 16 bytes, got ${rawKey.length}`);
  }
  const mainRaw = readFileSync(dbPath);
  const pages: Buffer[] = [];
  const nMain = Math.ceil(mainRaw.length / PAGE_SIZE);
  for (let i = 1; i <= nMain; i++) {
    let page = mainRaw.subarray((i - 1) * PAGE_SIZE, i * PAGE_SIZE);
    if (page.length === 0) break;
    if (page.length < PAGE_SIZE) {
      const p = Buffer.alloc(PAGE_SIZE);
      page.copy(p);
      page = p;
    }
    pages.push(decryptPage(rawKey, page, i));
  }

  let wal: Buffer;
  try {
    wal = readFileSync(walPath);
  } catch {
    return Buffer.concat(pages); // 无 WAL → 仅主库
  }
  const frameSize = 24 + PAGE_SIZE;
  if (wal.length < 32 + frameSize || wal.readUInt32BE(8) !== PAGE_SIZE) {
    return Buffer.concat(pages); // 无有效帧 / 页大小不符
  }
  const salt1 = wal.readUInt32BE(16);
  const salt2 = wal.readUInt32BE(20);
  const nFrames = Math.floor((wal.length - 32) / frameSize);

  // 仅收当前 WAL(salt 匹配)的帧;定位最后一个 commit 帧(其 dbSize 为提交后页数)。
  const valid: Array<{ pageNo: number; off: number }> = [];
  let lastCommit = -1;
  let dbSize = pages.length;
  for (let i = 0; i < nFrames; i++) {
    const f = 32 + i * frameSize;
    if (wal.readUInt32BE(f + 8) !== salt1 || wal.readUInt32BE(f + 12) !== salt2) continue;
    valid.push({ pageNo: wal.readUInt32BE(f), off: f + 24 });
    const commitSize = wal.readUInt32BE(f + 4);
    if (commitSize !== 0) {
      lastCommit = valid.length - 1;
      dbSize = commitSize;
    }
  }
  if (lastCommit < 0) return Buffer.concat(pages); // WAL 无已提交事务

  // 应用到最后一个 commit 为止;同页后写覆盖先写。
  for (let i = 0; i <= lastCommit; i++) {
    const { pageNo, off } = valid[i]!;
    try {
      const dec = decryptPage(rawKey, Buffer.from(wal.subarray(off, off + PAGE_SIZE)), pageNo);
      while (pages.length < pageNo) pages.push(Buffer.alloc(PAGE_SIZE));
      pages[pageNo - 1] = dec;
    } catch {
      /* 单帧解密失败则跳过,保留主库该页 */
    }
  }
  // page1 头部偏移 28 = 数据库页数;修正为提交后大小,确保 sqlite 看到全部新页。
  if (pages[0] && pages[0].length >= 32) pages[0].writeUInt32BE(dbSize, 28);
  return Buffer.concat(pages.slice(0, dbSize));
}
