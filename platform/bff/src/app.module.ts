import { Module } from "@nestjs/common";
import { APP_GUARD, APP_INTERCEPTOR } from "@nestjs/core";
import { HealthController } from "./health.controller.js";
import { ModulesController } from "./modules.controller.js";
import { MeController } from "./me.controller.js";
import { AuthController } from "./auth/auth.controller.js";
import { AuthGuard } from "./auth/auth.guard.js";
import { ConfigModule } from "./config/config.module.js";
import { AdminModule } from "./admin/admin.module.js";
import { AuthzModule } from "./authz/authz.module.js";
import { FilesModule } from "./files/files.module.js";
import { ApprovalModule } from "./approval/approval.module.js";
import { NotifyModule } from "./notify/notify.module.js";
import { EventsModule } from "./events/events.module.js";
import { AuditModule } from "./audit/audit.module.js";
import { CopilotModule } from "./copilot/copilot.module.js";
import { AuditInterceptor } from "./audit/audit.interceptor.js";
import { ResponseInterceptor } from "./common/response.interceptor.js";
import { TracingInterceptor } from "./common/tracing.interceptor.js";

/**
 * 平台 BFF / 网关编排层。
 * 已挂载：健康检查、模块注册表（/api/modules）、当前用户与权限（/api/me, /api/me/permissions）。
 * 全局鉴权守卫：除 @Public 端点外均需验签 token（开发态可兜底，见 auth/token.ts）。
 * 模块装配（在 main.ts，listen 前）：runModuleMigrations（模块迁移）→ mountModuleApis（apiRoutes→/api）
 *   → mountModuleEvents（manifest.events.subscribes→NATS→模块 eventHandlers）。
 */
@Module({
  imports: [AuthzModule, AuditModule, CopilotModule, ConfigModule, AdminModule, FilesModule, ApprovalModule, NotifyModule, EventsModule],
  controllers: [HealthController, ModulesController, MeController, AuthController],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: TracingInterceptor },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
    { provide: APP_GUARD, useClass: AuthGuard },
  ],
})
export class AppModule {}
