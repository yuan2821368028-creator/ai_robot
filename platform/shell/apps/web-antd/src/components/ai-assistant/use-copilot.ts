import { ref, watch } from 'vue';

import { useAccessStore } from '@vben/stores';

import { useChat } from '@ai-sdk/vue';

import {
  appendMessage,
  createConversation,
  getMessages,
} from '#/api/copilot';

const AI_URL =
  import.meta.env.VITE_AI_GATEWAY_URL ?? 'http://localhost:8790/ai/chat';

const CURRENT_KEY = 'copilot:current';

/**
 * Copilot 聊天 + 服务端会话持久化。包 useChat（流式、工具确认照旧），
 * 额外：增量把消息落库到 platform_core.ai_message（首条懒建会话），并支持加载/切换会话。
 */
export function useCopilot() {
  const accessStore = useAccessStore();
  const chat = useChat({
    api: AI_URL,
    fetch: ((url: string, opts: RequestInit = {}) =>
      fetch(url, {
        ...opts,
        headers: {
          ...(opts.headers ?? {}),
          Authorization: `Bearer ${accessStore.accessToken}`,
        },
      })) as typeof fetch,
  });
  const { isLoading, messages, setMessages, stop } = chat;

  // 当前会话 id：每个 useCopilot() 实例各自持有，与本实例的 messages/savedCount 同源。
  // localStorage 仅作跨实例「下次应展示哪个会话」的同步通道（整页 onMounted 据此 load），
  // 不再是模块级单例——否则悬浮窗与整页两个实例共享一个 currentId 会把各自的消息串写到对方会话。
  const currentId = ref<null | string>(localStorage.getItem(CURRENT_KEY));
  function setCurrent(id: null | string) {
    currentId.value = id;
    if (id) localStorage.setItem(CURRENT_KEY, id);
    else localStorage.removeItem(CURRENT_KEY);
  }

  // 已落库到当前会话的消息数（增量保存游标）
  let savedCount = 0;
  let creating = false;

  // 回放历史时，把当时未确认（state!=='result'）的写工具调用中性化为已结束态，
  // 渲染成不可交互的"已取消"小徽标，而非活的确认卡——避免对新 useChat 实例
  // addToolResult 一个它并不追踪的 toolCallId。
  function neutralizeParts(parts: unknown): any {
    if (!Array.isArray(parts)) return parts;
    return parts.map((t: any) =>
      t && t.state !== 'result'
        ? { ...t, state: 'result', result: { cancelled: true } }
        : t,
    );
  }

  /** 加载/切换到某会话（null = 清空开新的）。 */
  async function load(id: null | string) {
    // 先中止在途流：否则旧请求的 delta 会继续 append 进 messages，
    // settle 后被当作未保存消息写进新选中的会话（串话+污染游标）。
    stop();
    setCurrent(id);
    if (!id) {
      setMessages([]);
      savedCount = 0;
      return;
    }
    let rows;
    try {
      rows = await getMessages(id);
    } catch (error: any) {
      // 会话不存在(localStorage 脏缓存 / 已被删):清空回到"新会话"态,不卡界面、不刷 404。
      const status =
        error?.statusCode ?? error?.response?.status ?? error?.response?.data?.statusCode;
      if (status === 404) {
        setCurrent(null);
        setMessages([]);
        savedCount = 0;
        return;
      }
      throw error;
    }
    setMessages(
      rows.map((r) => ({
        id: r.id,
        role: r.role as 'assistant' | 'user',
        content: r.content,
        ...(r.parts ? { toolInvocations: neutralizeParts(r.parts) } : {}),
      })),
    );
    savedCount = rows.length;
  }

  /** 开新对话（清空，下次发消息时懒建会话）。 */
  function reset() {
    stop();
    setCurrent(null);
    setMessages([]);
    savedCount = 0;
  }

  // 增量落库：每次非流式 settle 后，把未保存的消息按序写入服务端。
  // 关键：必须同时 watch isLoading——流式收尾顺序是「最后一帧 delta（isLoading 仍 true）→ 随后 isLoading 翻 false（messages 不再变化）」。
  // 若只 watch messages，收尾那次会因 isLoading=true 提前 return，而 isLoading 翻 false 时已无 messages 变化再触发 → 永不落库。
  watch(
    [messages, isLoading],
    async () => {
      if (isLoading.value || messages.value.length <= savedCount) return;
      if (!currentId.value && !creating) {
        creating = true;
        try {
          const first = messages.value.find((m) => m.role === 'user');
          const { id } = await createConversation(
            (first?.content ?? '新会话').slice(0, 30),
          );
          setCurrent(id);
        } finally {
          creating = false;
        }
      }
      if (!currentId.value) return;
      for (let i = savedCount; i < messages.value.length; i++) {
        const m = messages.value[i];
        if (!m) continue;
        const parts = (m as any).toolInvocations ?? null;
        if (!m.content && !(parts && parts.length)) continue;
        // 顺序写，保证消息次序。失败时停在最后成功处（savedCount 不前进），
        // 下次 settle 从这里续写——既不未捕获 reject、也不跳过消息。
        // 残留重复风险仅剩"服务端写成功但响应丢失"的极小概率，可接受。
        try {
          // eslint-disable-next-line no-await-in-loop
          await appendMessage(currentId.value, {
            role: m.role,
            content: m.content ?? '',
            parts,
          });
        } catch (error: any) {
          const status =
            error?.statusCode ?? error?.response?.status ?? error?.response?.data?.statusCode;
          if (status === 404) {
            // 会话已不存在(脏缓存/被删):丢弃,下次发消息懒建新会话从头重存,终止 404 死循环。
            setCurrent(null);
            savedCount = 0;
          } else {
            console.warn('[copilot] appendMessage failed, will retry next settle', error);
          }
          break;
        }
        savedCount = i + 1;
      }
    },
    { deep: true },
  );

  return { ...chat, currentId, load, reset };
}

export type CopilotInstance = ReturnType<typeof useCopilot>;
