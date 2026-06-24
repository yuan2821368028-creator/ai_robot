import "dotenv/config"; // 最先：加载 .env（Node/tsx 不像 Bun 自动加载）
import "./otel.js"; // 初始化 OTel
import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { ensureCoreSchema } from "./db/migrate.js";
import { runModuleMigrations } from "./db/module-migrate.js";
import { mountModuleApis } from "./modules/module-api.host.js";
import { mountModuleEvents } from "./modules/module-events.host.js";
import { startModuleCron } from "./modules/module-cron.host.js";
import { startModuleRuntimes } from "./modules/module-runtime.host.js";
import { mountRealtime } from "./modules/realtime.host.js";

async function bootstrap() {
  // 全新库引导：底座 schema/表（platform_core.* 等）必须先于模块迁移与 API 挂载存在，
  // 否则首启时模块迁移引用 platform_core.role/app_user、mountModuleApis 查 feature_flag 都会找不到表。
  // 幂等（create ... if not exists），与 EventsService.onModuleInit 里的重复调用无冲突。
  await ensureCoreSchema();
  const app = await NestFactory.create(AppModule);
  // CORS：生产用 CORS_ALLOWED_ORIGINS（逗号分隔白名单）锁定来源；未配置时放行（本地开发）。
  // 鉴权走 Authorization 头不依赖 Cookie，但通配仍让任意站点可携带被盗 token 发请求，故生产务必设白名单。
  const corsOrigins = process.env.CORS_ALLOWED_ORIGINS?.split(",").map((s) => s.trim()).filter(Boolean);
  app.enableCors(
    corsOrigins?.length ? { origin: corsOrigins, credentials: true } : { origin: true, credentials: true },
  );
  app.setGlobalPrefix("api");
  // 迁移失败的模块被隔离（degraded），其 API/事件不挂载，不拖垮平台与其它模块。
  const degraded = await runModuleMigrations();
  // 模块 API 路由必须在 app.init() 之前挂：此时排在 Nest 兜底 404 之前才可达；body 由宿主自行解析。
  await mountModuleApis(app, degraded);
  // 实时通道(SSE)同样走原生 Express，须排在 Nest 兜底 404 之前。
  mountRealtime(app);
  // app.init() 触发 onModuleInit（NATS 连接、ensureCoreSchema）；listen() 不会重复 init。
  await app.init();
  // 事件订阅在 NATS 连接后挂（manifest.events.subscribes → NATS → 模块 eventHandlers）。
  await mountModuleEvents(app, degraded);
  const port = Number(process.env.BFF_PORT ?? 7000);
  // 默认只绑 127.0.0.1：bff 不直接对外，公网由反代按白名单放行（生产安全）。可用 BFF_HOST 覆盖。
  await app.listen(port, process.env.BFF_HOST ?? '127.0.0.1');
  // 模块定时任务（manifest.schedules → cron）。仅当显式开启，避免多实例重复执行。
  if (process.env.ENABLE_MODULE_CRON === "1") await startModuleCron();
  // 模块常驻运行时（入站轮询等）。各模块 startRuntime 自身防御（无数据则空转）；ENABLE_MODULE_RUNTIME=0 可关。
  if (process.env.ENABLE_MODULE_RUNTIME !== "0") await startModuleRuntimes();
  // eslint-disable-next-line no-console
  console.log(`🚀 BFF listening on http://localhost:${port}/api`);
}

void bootstrap();
