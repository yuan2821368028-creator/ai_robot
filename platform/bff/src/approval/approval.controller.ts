import { Body, Controller, Delete, Get, Param, Post, Query } from "@nestjs/common";
import { CurrentPrincipal } from "../auth/principal.decorator.js";
import type { Principal } from "../auth/token.js";
import { ApprovalService } from "./approval.service.js";

@Controller("approvals")
export class ApprovalController {
  constructor(private readonly approval: ApprovalService) {}

  // ── 流程定义 ──
  @Get("flows")
  listFlows(@CurrentPrincipal() p: Principal) {
    return this.approval.listFlows(p);
  }

  @Get("flows/:id")
  getFlow(@Param("id") id: string) {
    return this.approval.getFlow(id);
  }

  @Post("flows")
  saveFlow(@CurrentPrincipal() p: Principal, @Body() body: any) {
    return this.approval.saveFlow(p, body);
  }

  @Delete("flows/:id")
  deleteFlow(@Param("id") id: string) {
    return this.approval.deleteFlow(id);
  }

  // ── 待办任务 ──
  @Get("tasks/mine")
  myTasks(@CurrentPrincipal() p: Principal) {
    return this.approval.myTasks(p);
  }

  @Post("tasks/:id/approve")
  approve(@Param("id") id: string, @CurrentPrincipal() p: Principal, @Body() body: { comment?: string }) {
    return this.approval.act(id, p, "APPROVE", body?.comment);
  }

  @Post("tasks/:id/reject")
  reject(@Param("id") id: string, @CurrentPrincipal() p: Principal, @Body() body: { comment?: string }) {
    return this.approval.act(id, p, "REJECT", body?.comment);
  }

  // ── 审批实例 ──
  @Get()
  list(@CurrentPrincipal() p: Principal, @Query("state") state?: string, @Query("initiated") initiated?: string) {
    return this.approval.list(p, { state, initiated: initiated === "1" || initiated === "true" });
  }

  @Post()
  start(@CurrentPrincipal() p: Principal, @Body() body: any) {
    return this.approval.start(p, body);
  }

  @Get(":id")
  get(@Param("id") id: string) {
    return this.approval.get(id);
  }
}
