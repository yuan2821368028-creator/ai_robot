/**
 * 企微"私信本人"与"userid 解析"——都经 ERP 代发(ERP 在企微可信 IP;bot 在本机非可信 IP)。
 * 复用 M2M 服务 token(与 OBO 同一身份)。ERP 端点:/wecom/send-message、/wecom/resolve-userid。
 */
import { getServiceToken, type M2MConfig } from "./service-token.js";
import type { Settings } from "../core/settings.js";

function m2m(s: Settings): M2MConfig {
  return {
    tokenUrl: s.m2m_token_url,
    clientId: s.m2m_client_id,
    clientSecret: s.m2m_client_secret,
    resource: s.m2m_resource,
    scope: s.m2m_scope,
  };
}

async function erpPost(s: Settings, path: string, body: unknown): Promise<Record<string, unknown>> {
  const base = (s.erp_api_base || "").replace(/\/$/, "");
  if (!base) throw new Error("erp_api_base 未配置");
  const token = await getServiceToken(m2m(s));
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
  });
  const j = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  // ERP BFF 统一信封 {code,data,message};真正的 {ok,userid,...} 在 data 里。
  return j.data && typeof j.data === "object" ? (j.data as Record<string, unknown>) : j;
}

/**
 * 给某人主动发企微私信(无会话窗)。target 二选一:mobile 或 userid。
 * @returns ok=是否送达
 */
export async function sendDm(
  settings: Settings,
  target: { mobile?: string; userid?: string },
  content: string,
): Promise<{ ok: boolean; errmsg?: string }> {
  const body: Record<string, unknown> = { content };
  if (target.userid) body.touser = target.userid;
  else if (target.mobile) body.mobile = target.mobile;
  else return { ok: false, errmsg: "需要 mobile 或 userid" };
  try {
    const j = await erpPost(settings, "/wecom/send-message", body);
    return { ok: j.ok === true, errmsg: j.errmsg as string | undefined };
  } catch (e) {
    return { ok: false, errmsg: (e as Error).message };
  }
}

/** 把手机号 / 群@回调的密文 open_userid 解析成明文 userid(企微转换要可信 IP,经 ERP)。 */
export async function resolveUserid(
  settings: Settings,
  q: { mobile?: string; openUserid?: string },
): Promise<string> {
  try {
    const j = await erpPost(settings, "/wecom/resolve-userid", q);
    return j.ok === true && typeof j.userid === "string" ? j.userid : "";
  } catch {
    return "";
  }
}
