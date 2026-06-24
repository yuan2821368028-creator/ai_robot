import { Module } from "@nestjs/common";
import { ApprovalService } from "./approval.service.js";
import { ApprovalController } from "./approval.controller.js";
import { EventsModule } from "../events/events.module.js";

@Module({
  imports: [EventsModule],
  controllers: [ApprovalController],
  providers: [ApprovalService],
  exports: [ApprovalService],
})
export class ApprovalModule {}
