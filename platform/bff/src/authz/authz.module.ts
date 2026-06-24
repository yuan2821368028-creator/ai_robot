import { Module } from "@nestjs/common";
import { EnforcerService } from "./enforcer.service.js";

@Module({
  providers: [EnforcerService],
  exports: [EnforcerService],
})
export class AuthzModule {}
