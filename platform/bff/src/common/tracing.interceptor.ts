import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from "@nestjs/common";
import { SpanStatusCode, trace } from "@opentelemetry/api";
import { tap, type Observable } from "rxjs";

const tracer = trace.getTracer("platform-bff");

/** 每个请求一个 span，导出到 OTel Collector。 */
@Injectable()
export class TracingInterceptor implements NestInterceptor {
  intercept(ctx: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = ctx.switchToHttp().getRequest();
    const path = (req.originalUrl ?? req.url ?? "").split("?")[0];
    const span = tracer.startSpan(`${req.method} ${path}`, {
      attributes: { "http.method": req.method, "http.target": path },
    });
    return next.handle().pipe(
      tap({
        next: () => {
          span.setStatus({ code: SpanStatusCode.OK });
          span.end();
        },
        error: (e) => {
          span.recordException(e as Error);
          span.setStatus({ code: SpanStatusCode.ERROR, message: (e as Error).message });
          span.end();
        },
      }),
    );
  }
}
