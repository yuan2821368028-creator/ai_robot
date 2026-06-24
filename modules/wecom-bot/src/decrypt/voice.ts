/**
 * 语音消息(message_table.content_type=16)处理:定位本机缓存的明文 SILK + 解码成 WAV。
 *
 * 企微 5.0 Mac 把明文 SILK 落在另一处(不在账号 Data 目录):
 *   <容器Data>/Documents/Profiles/<CurrentProfile>/Caches/Voices/<YYYY-MM>/<hex32>/<hex32>.dat
 * 文件名(hex32)= 语音行 content(protobuf)的 field 10;.dat 开头为 \x02#!SILK_V3(带微信 0x02 前缀)。
 * 转写文本不进本机库(msg_voice2text 表为空),故走 silk-wasm 解码 + 外部 ASR(见 agent/volc-asr.ts)。
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";

/** 解析语音 content(protobuf):field 10 = 缓存文件 hex32,field 2 = 文件名(含日期,可空)。 */
export function parseVoiceContent(content: Buffer): { fileHex: string; fileName: string } | null {
  let i = 0;
  const varint = (): number => {
    let shift = 0, result = 0;
    while (i < content.length) {
      const b = content[i++]!;
      result |= (b & 0x7f) << shift;
      if (!(b & 0x80)) break;
      shift += 7;
    }
    return result >>> 0;
  };
  const fields: Record<number, Buffer> = {};
  while (i < content.length) {
    const tag = varint();
    const field = tag >> 3, wire = tag & 7;
    if (wire === 0) varint();
    else if (wire === 2) { const len = varint(); fields[field] = content.subarray(i, i + len); i += len; }
    else if (wire === 1) i += 8;
    else if (wire === 5) i += 4;
    else break;
  }
  const fileHex = fields[10]?.toString("latin1") ?? "";
  if (!/^[0-9a-f]{32}$/.test(fileHex)) return null;
  return { fileHex, fileName: fields[2]?.toString("latin1") ?? "" };
}

let voicesDirCache: { dataDir: string; dir: string | null } | null = null;

/**
 * 从 wecom_data_dir 反推语音缓存根目录。
 * dataDir = <容器Data>/Library/Application Support/WXWork/Data/<account>/Data
 * 向上找含 Documents/Profiles/setting.json 的层,读 CurrentProfile 拼出 Voices。
 */
export function resolveVoicesDir(dataDir: string): string | null {
  if (voicesDirCache?.dataDir === dataDir) return voicesDirCache.dir;
  let dir: string | null = null;
  let p = dataDir;
  for (let k = 0; k < 8; k++) {
    const profiles = join(p, "Documents", "Profiles");
    const settingFile = join(profiles, "setting.json");
    if (existsSync(settingFile)) {
      try {
        const profile = (JSON.parse(readFileSync(settingFile, "utf8")) as { CurrentProfile?: string }).CurrentProfile ?? "";
        const voices = profile ? join(profiles, profile, "Caches", "Voices") : "";
        if (voices && existsSync(voices)) { dir = voices; break; }
      } catch { /* 读不到就继续向上找 */ }
    }
    const up = dirname(p);
    if (up === p) break;
    p = up;
  }
  voicesDirCache = { dataDir, dir };
  return dir;
}

/** 根据语音行 content 定位本机 .dat 绝对路径;未缓存/解析失败返回 null。 */
export function locateVoiceSilk(dataDir: string, content: Buffer): string | null {
  const parsed = parseVoiceContent(content);
  if (!parsed) return null;
  const voices = resolveVoicesDir(dataDir);
  if (!voices) return null;
  const { fileHex, fileName } = parsed;
  const m = fileName.match(/^(\d{4})_(\d{2})/); // 文件名带日期则直接取月目录,否则遍历所有月
  const months: string[] = m ? [`${m[1]}-${m[2]}`] : [];
  try { for (const ym of readdirSync(voices)) if (!months.includes(ym)) months.push(ym); } catch { /* */ }
  for (const ym of months) {
    const p = join(voices, ym, fileHex, `${fileHex}.dat`);
    if (existsSync(p)) return p;
  }
  return null;
}

/** 解码 .dat(原始含 0x02 前缀)→ 16kHz/mono/s16le PCM,封 WAV 返回。silk-wasm 懒加载。 */
export async function decodeSilkToWav16k(datBuf: Buffer): Promise<Buffer> {
  const { decode } = await import("silk-wasm");
  const { data } = (await decode(datBuf, 16000)) as { data: Uint8Array };
  return pcm16kMonoToWav(Buffer.from(data));
}

function pcm16kMonoToWav(pcm: Buffer): Buffer {
  const rate = 16000, channels = 1, bits = 16;
  const blockAlign = (channels * bits) / 8;
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.length, 4); h.write("WAVE", 8);
  h.write("fmt ", 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(channels, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * blockAlign, 28); h.writeUInt16LE(blockAlign, 32); h.writeUInt16LE(bits, 34);
  h.write("data", 36); h.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([h, pcm]);
}
