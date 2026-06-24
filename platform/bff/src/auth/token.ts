import { jwtVerify, SignJWT } from "jose";

/**
 * 本地简单认证(无 Logto/OIDC)。登录成功后 signSession() 签发 HS256 会话 token,
 * 请求带 Authorization: Bearer <token>,resolvePrincipal() 用同一密钥验签。
 * 人 / Agent(service account) / 脚本统一为 Principal,Casbin 仍按 roles 鉴权。
 */
export interface Principal {
  sub: string;
  name?: string;
  /** 角色(用户角色或 service account 角色) */
  roles: string[];
  tenantId?: string;
  /** 是否机器身份 */
  serviceAccount: boolean;
  /** token 签发时间(秒) */
  iat?: number;
}

/** 无 token 时兜底为 admin。本地免登录联调用 AUTH_DEV_FALLBACK=1 开启;生产关。 */
const DEV_FALLBACK = process.env.AUTH_DEV_FALLBACK === "1";
const SECRET = new TextEncoder().encode(
  process.env.AUTH_JWT_SECRET || "dev-insecure-secret-change-me",
);

const DEV_ADMIN: Principal = {
  sub: "dev-admin",
  name: "Dev Admin",
  roles: ["admin"],
  serviceAccount: false,
};

/** 登录成功后签发会话 token(给 auth 登录端点用)。 */
export async function signSession(p: {
  sub: string;
  name?: string;
  roles: string[];
}): Promise<string> {
  return new SignJWT({ name: p.name, roles: p.roles })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(p.sub)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(SECRET);
}

function bearer(authHeader?: string): string | undefined {
  return authHeader?.startsWith("Bearer ") ? authHeader.slice(7) : undefined;
}

/** 解析并验签。返回 null 表示拒绝(无凭证且无兜底,或验签失败)。 */
export async function resolvePrincipal(authHeader?: string): Promise<Principal | null> {
  const token = bearer(authHeader);
  if (token) {
    try {
      const { payload } = await jwtVerify(token, SECRET);
      return {
        sub: (payload.sub as string) ?? "unknown",
        name: payload.name as string | undefined,
        roles: (payload.roles as string[]) ?? [],
        serviceAccount: false,
        iat: typeof payload.iat === "number" ? payload.iat : undefined,
      };
    } catch {
      return DEV_FALLBACK ? DEV_ADMIN : null;
    }
  }
  return DEV_FALLBACK ? DEV_ADMIN : null;
}
