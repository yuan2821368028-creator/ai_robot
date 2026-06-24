/**
 * 火山引擎(豆包)大模型录音文件识别·极速版(flash)客户端。
 * HTTP 同步单请求,直接吃 base64 音频(无需公网 URL / 对象存储),公网可达即可(不受企微可信IP限制)。
 * 鉴权两种:旧版双 header(App-Key + Access-Key),或新版单 X-Api-Key。成功看响应头 X-Api-Status-Code=20000000。
 */
import { randomUUID } from "node:crypto";
import type { Settings } from "../core/settings.js";

const FLASH_URL = "https://openspeech.bytedance.com/api/v3/auc/bigmodel/recognize/flash";
const RESOURCE_ID = "volc.bigasr.auc_turbo";

/** 把 WAV(16k/mono/s16le)转成文字。返回 ok=false 时 text 为空、errmsg 给原因。 */
export async function transcribe(settings: Settings, wav: Buffer): Promise<{ ok: boolean; text: string; errmsg?: string }> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    "X-Api-Resource-Id": RESOURCE_ID,
    "X-Api-Request-Id": randomUUID(),
    "X-Api-Sequence": "-1",
  };
  if (settings.volc_app_id && settings.volc_access_token) {
    headers["X-Api-App-Key"] = settings.volc_app_id;
    headers["X-Api-Access-Key"] = settings.volc_access_token;
  } else if (settings.volc_api_key) {
    headers["X-Api-Key"] = settings.volc_api_key;
  } else {
    return { ok: false, text: "", errmsg: "火山引擎密钥未配置(volc_app_id+volc_access_token 或 volc_api_key)" };
  }
  const body = {
    user: { uid: "wecom-bot" },
    audio: { data: wav.toString("base64"), format: "wav" },
    request: { model_name: "bigmodel", enable_itn: true, enable_punc: true },
  };
  let res: Response;
  try {
    res = await fetch(FLASH_URL, { method: "POST", headers, body: JSON.stringify(body) });
  } catch (e) {
    return { ok: false, text: "", errmsg: `火山请求失败: ${(e as Error).message}` };
  }
  const status = res.headers.get("X-Api-Status-Code") ?? "";
  const json = (await res.json().catch(() => ({}))) as { result?: { text?: string } };
  if (status !== "20000000") {
    const msg = res.headers.get("X-Api-Message") ?? JSON.stringify(json).slice(0, 200);
    return { ok: false, text: "", errmsg: `火山 status=${status || res.status} ${msg}` };
  }
  return { ok: true, text: json.result?.text ?? "" };
}
