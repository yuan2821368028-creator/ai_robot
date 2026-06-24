import { join, resolve } from "node:path";
import type { INestApplication } from "@nestjs/common";
import { SpanStatusCode, trace } from "@opentelemetry/api";
import { getDataScope } from "@platform/authz";
import type { AuthContext } from "@platform/sdk";
import { loadManifests } from "./registry.js";
import { resolvePrincipal } from "../auth/token.js";
import { sql } from "../db/pg.js";
import { EnforcerService } from "../authz/enforcer.service.js";
import { AuditService } from "../audit/audit.service.js";
import { ConfigService } from "../config/config.service.js";

/** 模块路由走裸 Express、绕过 Nest 拦截器，这里自建 span 补上链路追踪。 */
const tracer = trace.getTracer("module-api-host");

/**
 * 模块 API 宿主：启动时把各模块 src/api 声明的 apiRoutes 挂到 Express（/api 前缀下），
 * 统一套上 身份解析 → Casbin 校验 capability.requires → 注入 AuthContext → 写审计 → 标准响应信封。
 * 这样模块只写薄薄的 apiRoutes，鉴权/审计/数据范围由平台统一兜底（一核三面落地）。
 */

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
interface ApiRoute {
  method: Method;
  path: string;
  capability: string;
  /** 可选输入校验（zod schema 的 .parse）；平台校验 query/body 后再调 handler，失败回 400。 */
  input?: { parse: (data: unknown) => unknown };
  handler: (ctx: AuthContext, payload: unknown, params: Record<string, string>) => Promise<unknown>;
}

const ROOT = resolve(import.meta.dirname, "../../../..");

/** 自行解析请求体：模块路由排在 Nest body-parser 之前，req.body 不可用时直接读流。 */
async function readJsonBody(req: any): Promise<unknown> {
  if (req.body !== undefined) return req.body;
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c: Buffer) => (data += c));
    req.on("end", () => {
      try {
        resolve(data ? JSON.parse(data) : {});
      } catch {
        resolve({});
      }
    });
    req.on("error", () => resolve({}));
  });
}

export async function mountModuleApis(
  app: INestApplication,
  skip: Set<string> = new Set(),
): Promise<void> {
  const manifests = await loadManifests();
  const enforcer = app.get(EnforcerService, { strict: false });
  const audit = app.get(AuditService, { strict: false });
  const config = app.get(ConfigService, { strict: false });
  const expressApp = app.getHttpAdapter().getInstance();

  let count = 0;
  for (const m of manifests) {
    if (skip.has(m.id)) {
      // eslint-disable-next-line no-console
      console.warn(`[module-host] 模块 ${m.id} 已隔离（迁移失败），跳过挂载其 API`);
      continue;
    }
    if (!(await config.isEnabled(m.featureFlag))) {
      // eslint-disable-next-line no-console
      console.warn(`[module-host] 模块 ${m.id} feature flag 关闭，跳过挂载其 API`);
      continue;
    }
    let mod: { apiRoutes?: ApiRoute[] };
    try {
      mod = await import(join(ROOT, "modules", m.id, "src", "api", "index.ts"));
    } catch (e) {
      // eslint-disable-next-line no-console
      console.error(`[module-host] 加载 ${m.id} 的 api 失败：`, (e as Error).message);
      continue;
    }
    const capRequires = new Map(m.capabilities.map((c) => [c.id, c.requires]));
    for (const route of mod.apiRoutes ?? []) {
      const requires = capRequires.get(route.capability);
      if (!requires) {
        // eslint-disable-next-line no-console
        console.error(`[module-host] ${m.id} 路由 ${route.path} 绑定了未声明能力 ${route.capability}，跳过`);
        continue;
      }
      const i = requires.lastIndexOf(":");
      register(expressApp, audit, enforcer, route, requires.slice(0, i), requires.slice(i + 1));
      count++;
    }
  }
  // eslint-disable-next-line no-console
  console.log(`🧩 已挂载 ${count} 个模块 API 路由（/api/*）`);
}

function register(
  expressApp: any,
  audit: AuditService,
  enforcer: EnforcerService,
  route: ApiRoute,
  resource: string,
  action: string,
): void {
  const fullPath = `/api${route.path}`;
  const verb = route.method.toLowerCase();
  expressApp[verb](fullPath, async (req: any, res: any) => {
    const span = tracer.startSpan(`${route.method} ${fullPath}`, {
      attributes: {
        "http.method": route.method,
        "http.route": fullPath,
        "module.capability": route.capability,
        "rbac.resource": resource,
        "rbac.action": action,
      },
    });
    try {
      // 验签失败（过期/无效 token）必须回 401，否则前端收到 500 不会触发重新登录，页面静默空白。
      let principal;
      try {
        principal = await resolvePrincipal(req.headers.authorization);
      } catch {
        span.setAttribute("http.status_code", 401);
        span.setStatus({ code: SpanStatusCode.ERROR, message: "token 验签失败" });
        res.status(401).json({ code: 401, data: null, message: "登录已过期或无效，请重新登录" });
        return;
      }
      if (!principal) {
        span.setAttribute("http.status_code", 401);
        span.setStatus({ code: SpanStatusCode.ERROR, message: "缺少有效凭证" });
        res.status(401).json({ code: 401, data: null, message: "缺少有效凭证" });
        return;
      }
      if (principal.roles.length === 0 && principal.sub) {
        const rows = await sql<{ role_key: string }[]>`
          select role_key from platform_core.user_role where logto_id = ${principal.sub}
        `;
        principal.roles = rows.map((r) => r.role_key);
      }
      span.setAttribute("enduser.id", principal.sub);

      const dom = principal.tenantId ?? "default";
      const e = await enforcer.getEnforcer();
      for (const role of principal.roles) {
        if (!(await e.hasGroupingPolicy(principal.sub, role, dom))) {
          await e.addGroupingPolicy(principal.sub, role, dom);
        }
      }
      const scope = await getDataScope(e, principal.sub, dom, resource, action);
      if (!scope) {
        span.setAttribute("http.status_code", 403);
        span.setStatus({ code: SpanStatusCode.ERROR, message: `无权限：${resource}:${action}` });
        res.status(403).json({ code: 403, data: null, message: `无权限：${resource}:${action}` });
        return;
      }
      span.setAttribute("rbac.scope", scope);

      const ctx: AuthContext = {
        subjectId: principal.sub,
        subjectType: principal.serviceAccount ? "service" : "user",
        roles: principal.roles,
        tenantId: dom,
        dataScope: scope,
      };
      let payload = route.method === "GET" ? req.query : await readJsonBody(req);
      if (route.input) {
        try {
          payload = route.input.parse(payload);
        } catch (e) {
          span.setAttribute("http.status_code", 400);
          span.setStatus({ code: SpanStatusCode.ERROR, message: "输入校验失败" });
          res
            .status(400)
            .json({ code: 400, data: null, message: `输入校验失败：${(e as Error).message}` });
          return;
        }
      }
      const data = await route.handler(ctx, payload, req.params ?? {});

      if (route.method !== "GET") {
        void audit.log({
          actor: principal.sub,
          actorKind: principal.serviceAccount ? "service-account" : "user",
          tenantId: dom,
          action: `${resource}:${action}`,
          resource,
          method: route.method,
          path: req.path,
          status: 200,
        });
      }
      span.setAttribute("http.status_code", 200);
      span.setStatus({ code: SpanStatusCode.OK });
      res.json({ code: 0, data, message: "success" });
    } catch (err) {
      span.recordException(err as Error);
      span.setAttribute("http.status_code", 500);
      span.setStatus({ code: SpanStatusCode.ERROR, message: (err as Error).message });
      // eslint-disable-next-line no-console
      console.error(`[module-host] ${route.method} ${route.path} 出错：`, err);
      res.status(500).json({ code: 500, data: null, message: (err as Error).message });
    } finally {
      span.end();
    }
  });
}
