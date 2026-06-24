import { Body, Controller, Post, UnauthorizedException } from "@nestjs/common";
import { Public } from "./auth.guard.js";
import { signSession } from "./token.js";

/** 本地登录:校验用户名/密码,签发 HS256 会话 token。生产可换成查 app_user 的密码列。 */
@Controller("auth")
export class AuthController {
  @Public()
  @Post("login")
  async login(@Body() b: { username?: string; password?: string }) {
    const user = process.env.AUTH_ADMIN_USER || "admin";
    const pass = process.env.AUTH_ADMIN_PASSWORD || "admin";
    if (b.username === user && b.password === pass) {
      return { accessToken: await signSession({ sub: user, name: user, roles: ["admin"] }) };
    }
    throw new UnauthorizedException("用户名或密码错误");
  }
}
