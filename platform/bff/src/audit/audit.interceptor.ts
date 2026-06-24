import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import { tap, type Observable } from "rxjs";
import type { Principal } from "../auth/token.js";
import { AuditService } from "./audit.service.js";

const WRITE = new Set(["POST", "PUT", "DELETE", "PATCH"]);

/** 自动给写操作(POST/PUT/DELETE/PATCH)留痕。读操作不记。 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(private readonly audit: AuditService) {}

  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest();
    const res = ctx.switchToHttp().getResponse();
    const method: string = req.method;
    if (!WRITE.has(method)) return next.handle();

    return next.handle().pipe(
      tap(() => {
        const p = req.principal as Principal | undefined;
        if (!p) return;
        const path: string = req.originalUrl ?? req.url ?? "";
        void this.audit.log({
          actor: p.sub,
          actorKind: p.serviceAccount ? "service-account" : "user",
          tenantId: p.tenantId ?? "default",
          action: `${method} ${path.split("?")[0]}`,
          method,
          path: path.split("?")[0],
          status: res.statusCode,
        });
      }),
    );
  }
}
