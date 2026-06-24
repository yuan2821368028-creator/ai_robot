/**
 * ERP 服务账号(M2M)token:OAuth2 client_credentials 取 access_token,内存缓存,提前 60s 刷新。
 * 用于身份透传型 MCP server 的 Authorization(配合 X-On-Behalf-Of:发起人 身份头)。
 * 配置来自 settings.m2m_*;未配齐(无 client_id/secret/token_url)则返回 ""(=不带服务 token)。
 */
export interface M2MConfig {
  tokenUrl: string;
  clientId: string;
  clientSecret: string;
  resource: string;
  scope: string;
}

let cached: { key: string; token: string; expMs: number } | undefined;

/** 取服务 token;缓存命中(剩余 >60s)直接返回。未配齐返回 ""。 */
export async function getServiceToken(cfg: M2MConfig): Promise<string> {
  if (!cfg.tokenUrl || !cfg.clientId || !cfg.clientSecret) return "";
  const key = `${cfg.tokenUrl}|${cfg.clientId}|${cfg.resource}|${cfg.scope}`;
  const now = Date.now();
  if (cached && cached.key === key && cached.expMs - 60_000 > now) return cached.token;

  const body = new URLSearchParams({ grant_type: "client_credentials" });
  if (cfg.resource) body.set("resource", cfg.resource);
  if (cfg.scope) body.set("scope", cfg.scope);
  const basic = Buffer.from(`${cfg.clientId}:${cfg.clientSecret}`).toString("base64");

  const res = await fetch(cfg.tokenUrl, {
    method: "POST",
    headers: {
      "content-type": "application/x-www-form-urlencoded",
      authorization: `Basic ${basic}`,
    },
    body: body.toString(),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`M2M token 获取失败: ${res.status} ${detail.slice(0, 200)}`);
  }
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (!data.access_token) throw new Error("M2M token 响应无 access_token");
  cached = { key, token: data.access_token, expMs: now + (data.expires_in ?? 3600) * 1000 };
  return cached.token;
}
