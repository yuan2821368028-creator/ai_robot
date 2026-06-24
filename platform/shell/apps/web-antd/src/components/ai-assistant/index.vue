<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRouter } from 'vue-router';

import { IconifyIcon } from '@vben/icons';

import CopilotChat from './copilot-chat.vue';
import { useCopilot } from './use-copilot';

const open = ref(false);
const router = useRouter();
const copilot = useCopilot();
const { messages, reset, isLoading } = copilot;

const hasMsg = computed(() => messages.value.length > 0);

function newChat() {
  reset();
}

function maximize() {
  // 流式回复未结束时不跳转：整页 onMounted 会从服务端 load 尚未落库的旧状态（丢最后一条）。
  if (isLoading.value) return;
  open.value = false;
  router.push('/copilot/index');
}
</script>

<template>
  <!-- 右下角浮动按钮 -->
  <button v-if="!open" class="ai-fab" title="AI 助手" @click="open = true">
    <IconifyIcon icon="lucide:sparkles" class="size-6" />
  </button>

  <!-- 对话面板（快速问；放大进整页看历史） -->
  <div v-show="open" class="ai-panel">
    <div class="ai-head">
      <div class="ai-head-l">
        <div class="ai-logo"><IconifyIcon icon="lucide:sparkles" class="size-[18px]" /></div>
        <div>
          <div class="ai-title">AI 助手</div>
          <div class="ai-sub">ERP 智能助手 · 按你的权限取数</div>
        </div>
      </div>
      <div class="ai-head-actions">
        <button
          class="ai-icon-btn"
          :title="isLoading ? '回复中…稍候再放大' : '放大到整页'"
          :disabled="isLoading"
          @click="maximize"
        >
          <IconifyIcon icon="lucide:maximize-2" class="size-[18px]" />
        </button>
        <button v-if="hasMsg" class="ai-icon-btn" title="新对话" @click="newChat">
          <IconifyIcon icon="lucide:square-pen" class="size-[18px]" />
        </button>
        <button class="ai-icon-btn" title="关闭" @click="open = false">
          <IconifyIcon icon="lucide:x" class="size-[18px]" />
        </button>
      </div>
    </div>

    <CopilotChat :copilot="copilot" />
  </div>
</template>

<style scoped>
.ai-fab {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 1000;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  color: #fff;
  cursor: pointer;
  background: linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary) / 80%));
  border: none;
  border-radius: 9999px;
  box-shadow: 0 8px 24px hsl(var(--primary) / 35%);
  transition: transform 0.15s;
}
.ai-fab:hover {
  transform: scale(1.06);
}
.ai-panel {
  position: fixed;
  right: 24px;
  bottom: 24px;
  z-index: 1000;
  display: flex;
  flex-direction: column;
  width: 520px;
  height: min(760px, calc(100vh - 56px));
  overflow: hidden;
  background: hsl(var(--card));
  border: 1px solid hsl(var(--border));
  border-radius: 16px;
  box-shadow: 0 20px 60px rgb(0 0 0 / 35%);
}
.ai-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 14px 16px;
  border-bottom: 1px solid hsl(var(--border));
}
.ai-head-l {
  display: flex;
  gap: 10px;
  align-items: center;
}
.ai-head-actions {
  display: flex;
  gap: 2px;
  align-items: center;
}
.ai-logo {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 34px;
  height: 34px;
  color: #fff;
  background: linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary) / 75%));
  border-radius: 9px;
}
.ai-title {
  font-size: 15px;
  font-weight: 600;
  color: hsl(var(--foreground));
}
.ai-sub {
  font-size: 11.5px;
  color: hsl(var(--muted-foreground));
}
.ai-icon-btn {
  display: flex;
  padding: 6px;
  color: hsl(var(--muted-foreground));
  cursor: pointer;
  background: none;
  border: none;
  border-radius: 8px;
}
.ai-icon-btn:hover {
  background: hsl(var(--accent));
}
.ai-icon-btn:disabled {
  cursor: not-allowed;
  opacity: 0.4;
}
.ai-icon-btn:disabled:hover {
  background: none;
}
</style>
