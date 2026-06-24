import {
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { resolvePrincipal } from "./token.js";
import { sql } from "../db/pg.js";
import { valkey } from "../db/valkey.js";
import {
  LOGOUT_CUT_PREFIX,
  ONLINE_PREFIX,
  ONLINE_TTL,
} from "../admin/monitor.service.js";

export const PUBLIC_KEY = "isPublic";
/** 标记无需鉴权的端点（如健康检查） */
export const Public = () => SetMetadata(PUBLIC_KEY, true);

/** 全局鉴权守卫：验签 token → 挂 req.principal；缺凭证/验签失败拒绝（开发态兜底见 token.ts）。 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_KEY, [
      ctx.getHandler(),
      ctx.getClass(),
    ]);
    if (isPublic) return true;

    const req = ctx.switchToHttp().getRequest();
    let principal;
    try {
      principal = await resolvePrincipal(req.headers.authorization);
    } catch {
      throw new UnauthorizedException("token 验签失败");
    }
    if (!principal) throw new UnauthorizedException("缺少有效凭证");
    // 真实 Logto token 不带 roles → 按 logto_id(=sub) 从 user_role 补全
    if (principal.roles.length === 0 && principal.sub) {
      const rows = await sql<{ role_key: string }[]>`
        select role_key from platform_core.user_role where logto_id = ${principal.sub}
      `;
      principal.roles = rows.map((r) => r.role_key);
    }
    req.principal = principal;

    // 在线会话登记 + 强制下线水位校验（真实人类身份；Valkey 故障不阻断请求）
    if (!principal.serviceAccount && principal.sub) {
      try {
        const cut = (await valkey.send("GET", [
          `${LOGOUT_CUT_PREFIX}${principal.sub}`,
        ])) as string | null;
        if (cut && principal.iat && principal.iat * 1000 < Number(cut)) {
          throw new UnauthorizedException("会话已被强制下线，请重新登录");
        }
        await this.touchOnline(req, principal.sub, principal.name, principal.roles);
      } catch (e) {
        if (e instanceof UnauthorizedException) throw e;
      }
    }
    return true;
  }

  private async touchOnline(
    req: any,
    sub: string,
    name: string | undefined,
    roles: string[],
  ) {
    const key = `${ONLINE_PREFIX}${sub}`;
    const prev = (await valkey.send("GET", [key])) as string | null;
    const loginAt = prev ? (JSON.parse(prev).loginAt ?? Date.now()) : Date.now();
    const ip =
      (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ||
      req.ip ||
      req.socket?.remoteAddress;
    const rec = JSON.stringify({
      sub,
      name,
      roles,
      ip,
      ua: req.headers["user-agent"],
      loginAt,
      lastAt: Date.now(),
    });
    await valkey.send("SET", [key, rec, "EX", String(ONLINE_TTL)]);
  }
}
