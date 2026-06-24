import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { Principal } from "./token.js";

/** 取当前已验签的调用方（由 AuthGuard 挂在 req.principal）。 */
export const CurrentPrincipal = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): Principal =>
    ctx.switchToHttp().getRequest().principal,
);
