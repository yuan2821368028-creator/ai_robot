import { Module } from "@nestjs/common";
import { AdminService } from "./admin.service.js";
import { MonitorService } from "./monitor.service.js";
import { AdminController } from "./admin.controller.js";
import { AuthzModule } from "../authz/authz.module.js";

@Module({
  imports: [AuthzModule],
  controllers: [AdminController],
  providers: [AdminService, MonitorService],
  exports: [AdminService],
})
export class AdminModule {}
