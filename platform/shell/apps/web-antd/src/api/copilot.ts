/**
 * AI Copilot 会话记录接口。经 BFF /api/copilot/*，按当前用户隔离。
 * requestClient 自动解包 {code,data,message} 信封并返回 data。
 */
import { requestClient } from '#/api/request';

export interface Conversation {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface ChatMessageRow {
  id: string;
  role: string;
  content: string;
  parts?: unknown;
  createdAt: string;
}

export function listConversations(params?: { limit?: number; offset?: number }) {
  return requestClient.get<Conversation[]>('/copilot/conversations', { params });
}

export function createConversation(title?: string) {
  return requestClient.post<{ id: string }>('/copilot/conversations', { title });
}

export function getMessages(id: string) {
  return requestClient.get<ChatMessageRow[]>(
    `/copilot/conversations/${id}/messages`,
  );
}

export function appendMessage(
  id: string,
  body: { role: string; content: string; parts?: unknown },
) {
  return requestClient.post<{ id: string }>(
    `/copilot/conversations/${id}/messages`,
    body,
  );
}

export function renameConversation(id: string, title: string) {
  return requestClient.put<{ ok: true }>(`/copilot/conversations/${id}`, {
    title,
  });
}

export function deleteConversation(id: string) {
  return requestClient.delete<{ ok: true }>(`/copilot/conversations/${id}`);
}
