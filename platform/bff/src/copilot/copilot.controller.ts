import { Body, Controller, Delete, Get, Param, Post, Put, Query } from "@nestjs/common";
import { CurrentPrincipal } from "../auth/principal.decorator.js";
import type { Principal } from "../auth/token.js";
import { CopilotService } from "./copilot.service.js";

/** AI Copilot 会话记录。全局 AuthGuard 已挂 principal；按 principal.sub 隔离到本人。 */
@Controller("copilot")
export class CopilotController {
  constructor(private readonly svc: CopilotService) {}

  @Get("conversations")
  list(@CurrentPrincipal() p: Principal, @Query("limit") limit?: string, @Query("offset") offset?: string) {
    return this.svc.listConversations(p.sub, limit ? Number(limit) : undefined, offset ? Number(offset) : undefined);
  }

  @Post("conversations")
  create(@CurrentPrincipal() p: Principal, @Body() body: { title?: string }) {
    return this.svc.createConversation(p.sub, p.tenantId ?? "default", body?.title ?? "");
  }

  @Get("conversations/:id/messages")
  messages(@CurrentPrincipal() p: Principal, @Param("id") id: string, @Query("limit") limit?: string) {
    return this.svc.listMessages(p.sub, id, limit ? Number(limit) : undefined);
  }

  @Post("conversations/:id/messages")
  append(
    @CurrentPrincipal() p: Principal,
    @Param("id") id: string,
    @Body() body: { role: string; content: string; parts?: unknown },
  ) {
    return this.svc.appendMessage(p.sub, id, body);
  }

  @Put("conversations/:id")
  rename(@CurrentPrincipal() p: Principal, @Param("id") id: string, @Body() body: { title: string }) {
    return this.svc.rename(p.sub, id, body.title);
  }

  @Delete("conversations/:id")
  remove(@CurrentPrincipal() p: Principal, @Param("id") id: string) {
    return this.svc.remove(p.sub, id);
  }
}
