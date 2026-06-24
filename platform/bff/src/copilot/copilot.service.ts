import { Injectable, NotFoundException } from "@nestjs/common";
import { jsonb, sql } from "../db/pg.js";

export interface ChatMessageInput {
  role: string;
  content: string;
  parts?: unknown;
}

/** AI Copilot 会话持久化。按用户隔离：所有读写都经 assertOwn，越权视同不存在。 */
@Injectable()
export class CopilotService {
  async listConversations(userId: string, limit = 50, offset = 0) {
    const lim = Math.min(Math.max(limit, 1), 100);
    return sql`
      select id, title, created_at as "createdAt", updated_at as "updatedAt"
      from platform_core.ai_conversation
      where user_id = ${userId}
      order by updated_at desc
      limit ${lim} offset ${Math.max(offset, 0)}
    `;
  }

  async createConversation(userId: string, tenantId: string, title: string) {
    const [row] = await sql<{ id: string }[]>`
      insert into platform_core.ai_conversation (user_id, tenant_id, title)
      values (${userId}, ${tenantId}, ${title?.trim() || "新会话"})
      returning id
    `;
    return { id: row!.id };
  }

  async listMessages(userId: string, conversationId: string, limit = 200) {
    await this.assertOwn(userId, conversationId);
    // 取最近 limit 条（倒序取、正序展示），给长会话兜底；"加载更早"分页后续再做。
    const lim = Math.min(Math.max(limit, 1), 1000);
    return sql`
      select id, role, content, parts, created_at as "createdAt" from (
        select id, role, content, parts, created_at
        from platform_core.ai_message
        where conversation_id = ${conversationId}
        order by created_at desc
        limit ${lim}
      ) t
      order by created_at
    `;
  }

  async appendMessage(userId: string, conversationId: string, m: ChatMessageInput) {
    await this.assertOwn(userId, conversationId);
    const [row] = await sql<{ id: string }[]>`
      insert into platform_core.ai_message (conversation_id, role, content, parts)
      values (${conversationId}, ${m.role}, ${m.content}, ${m.parts != null ? jsonb(m.parts) : null})
      returning id
    `;
    await sql`update platform_core.ai_conversation set updated_at = now() where id = ${conversationId}`;
    return { id: row!.id };
  }

  async rename(userId: string, conversationId: string, title: string) {
    await this.assertOwn(userId, conversationId);
    await sql`
      update platform_core.ai_conversation
      set title = ${title?.trim() || "新会话"}, updated_at = now()
      where id = ${conversationId}
    `;
    return { ok: true as const };
  }

  async remove(userId: string, conversationId: string) {
    await this.assertOwn(userId, conversationId);
    await sql`delete from platform_core.ai_conversation where id = ${conversationId}`;
    return { ok: true as const };
  }

  private async assertOwn(userId: string, conversationId: string): Promise<void> {
    const [row] = await sql<{ id: string }[]>`
      select id from platform_core.ai_conversation
      where id = ${conversationId} and user_id = ${userId}
    `;
    if (!row) throw new NotFoundException("会话不存在");
  }
}
