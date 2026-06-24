<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { Button, Modal } from 'ant-design-vue';

import type { Conversation } from '#/api/copilot';

import {
  deleteConversation,
  listConversations,
  renameConversation,
} from '#/api/copilot';
import CopilotChat from '#/components/ai-assistant/copilot-chat.vue';
import { useCopilot } from '#/components/ai-assistant/use-copilot';

const copilot = useCopilot();
const conversations = ref<Conversation[]>([]);
const loading = ref(false);

async function refresh() {
  loading.value = true;
  try {
    conversations.value = await listConversations();
  } finally {
    loading.value = false;
  }
}

async function openConv(id: string) {
  if (copilot.currentId.value === id) return;
  await copilot.load(id);
}

function newConv() {
  copilot.reset();
}

async function onRename(c: Conversation) {
  // eslint-disable-next-line no-alert
  const title = window.prompt('重命名会话', c.title);
  if (title === null || !title.trim()) return;
  await renameConversation(c.id, title.trim());
  await refresh();
}

function onDelete(c: Conversation) {
  Modal.confirm({
    title: '删除会话',
    content: `确认删除「${c.title}」？此操作不可撤销。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: async () => {
      await deleteConversation(c.id);
      if (copilot.currentId.value === c.id) copilot.reset();
      await refresh();
    },
  });
}

onMounted(async () => {
  await refresh();
  // 放大带上下文：若有当前会话，加载它
  if (copilot.currentId.value) await copilot.load(copilot.currentId.value);
});

// 一轮对话结束（落库后）刷新列表，更新标题/排序
watch(
  () => copilot.isLoading.value,
  (now, prev) => {
    if (prev && !now) refresh();
  },
);
</script>

<template>
  <div class="cp-page">
    <!-- 左：会话列表 -->
    <aside class="cp-side">
      <Button type="primary" block class="cp-new" @click="newConv">
        <IconifyIcon icon="lucide:square-pen" class="size-4" />
        新对话
      </Button>
      <div class="cp-list">
        <div v-if="conversations.length === 0" class="cp-empty">暂无会话记录</div>
        <div
          v-for="c in conversations"
          :key="c.id"
          class="cp-item"
          :class="{ active: c.id === copilot.currentId.value }"
          @click="openConv(c.id)"
        >
          <IconifyIcon icon="lucide:message-square" class="size-4 cp-item-ic" />
          <span class="cp-item-t">{{ c.title }}</span>
          <span class="cp-item-actions">
            <button class="cp-act" title="重命名" @click.stop="onRename(c)">
              <IconifyIcon icon="lucide:pencil" class="size-[14px]" />
            </button>
            <button class="cp-act" title="删除" @click.stop="onDelete(c)">
              <IconifyIcon icon="lucide:trash-2" class="size-[14px]" />
            </button>
          </span>
        </div>
      </div>
    </aside>

    <!-- 右：聊天 -->
    <section class="cp-main">
      <CopilotChat :copilot="copilot" />
    </section>
  </div>
</template>

<style scoped>
.cp-page {
  display: flex;
  height: 100%;
  overflow: hidden;
  background: hsl(var(--card));
  border: 1px solid hsl(var(--border));
  border-radius: 12px;
}
.cp-side {
  display: flex;
  flex-direction: column;
  flex-shrink: 0;
  width: 264px;
  padding: 14px;
  border-right: 1px solid hsl(var(--border));
}
.cp-new {
  display: flex;
  gap: 6px;
  align-items: center;
  justify-content: center;
  margin-bottom: 12px;
}
.cp-list {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  overflow-y: auto;
}
.cp-empty {
  padding: 24px 8px;
  font-size: 13px;
  color: hsl(var(--muted-foreground));
  text-align: center;
}
.cp-item {
  display: flex;
  gap: 8px;
  align-items: center;
  padding: 9px 10px;
  cursor: pointer;
  border-radius: 8px;
}
.cp-item:hover {
  background: hsl(var(--accent));
}
.cp-item.active {
  background: hsl(var(--primary) / 12%);
}
.cp-item-ic {
  flex-shrink: 0;
  color: hsl(var(--muted-foreground));
}
.cp-item-t {
  flex: 1;
  overflow: hidden;
  font-size: 13.5px;
  color: hsl(var(--foreground));
  text-overflow: ellipsis;
  white-space: nowrap;
}
.cp-item-actions {
  display: none;
  gap: 2px;
  flex-shrink: 0;
}
.cp-item:hover .cp-item-actions {
  display: flex;
}
.cp-act {
  display: flex;
  padding: 3px;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  background: none;
  border: none;
  border-radius: 6px;
}
.cp-act:hover {
  color: hsl(var(--primary));
  background: hsl(var(--background));
}
.cp-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
}
</style>
