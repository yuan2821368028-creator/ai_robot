import { Body, Controller, Get, Post, Query } from "@nestjs/common";
import { CurrentPrincipal } from "../auth/principal.decorator.js";
import type { Principal } from "../auth/token.js";
import { AuditService } from "./audit.service.js";

@Controller("audit")
export class AuditController {
  constructor(private readonly audit: AuditService) {}

  @Get()
  list(@Query("q") q?: string, @Query("limit") limit?: string, @Query("offset") offset?: string) {
    return this.audit.list({
      q,
      limit: limit ? Number(limit) : undefined,
      offset: offset ? Number(offset) : undefined,
    });
  }

  /**
   * AI 网关回填留痕：每次助手对话结束后以「当前用户身份」记一条 ai:chat（含 token 用量、调用的工具）。
   * 写操作本身已由模块宿主审计；此处补 AI 对话与只读工具调用的可查留痕。
   */
  @Post("ai")
  recordAi(
    @CurrentPrincipal() p: Principal,
    @Body()
    body: {
      model?: string;
      tokens?: { prompt?: number; completion?: number; total?: number };
      tools?: string[];
      messageCount?: number;
    },
  ) {
    return this.audit.log({
      actor: p.sub,
      actorKind: p.serviceAccount ? "service-account" : "user",
      tenantId: p.tenantId ?? "default",
      action: "ai:chat",
      resource: "ai-gateway",
      method: "POST",
      path: "/ai/chat",
      status: 200,
      meta: {
        model: body.model,
        tokens: body.tokens,
        tools: body.tools ?? [],
        messageCount: body.messageCount,
      },
    });
  }
}
