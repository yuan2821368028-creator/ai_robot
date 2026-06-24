<script lang="ts" setup>
import type { MenuRecordRaw } from '@vben/types';

import { ref } from 'vue';

import { IconifyIcon } from '@vben/icons';

import { Dropdown } from 'ant-design-vue';

interface Props {
  workspaces: MenuRecordRaw[];
  active?: MenuRecordRaw;
  collapsed?: boolean;
}

defineProps<Props>();
const emit = defineEmits<{ select: [workspace: MenuRecordRaw] }>();

const open = ref(false);

function pick(ws: MenuRecordRaw) {
  open.value = false;
  emit('select', ws);
}
</script>

<template>
  <Dropdown v-model:open="open" :trigger="['click']" placement="bottomLeft">
    <button
      type="button"
      :class="[
        'hover:bg-accent flex w-full items-center gap-2 rounded-md p-2 transition-colors',
        collapsed ? 'justify-center' : 'text-left',
      ]"
    >
      <span
        class="bg-primary text-primary-foreground flex size-9 shrink-0 items-center justify-center rounded-md"
      >
        <IconifyIcon
          :icon="(active?.icon as any) || 'lucide:layout-grid'"
          class="size-5"
        />
      </span>
      <template v-if="!collapsed">
        <span class="min-w-0 flex-1">
          <span class="text-foreground block truncate text-sm font-semibold">
            天工群聊机器人
          </span>
          <span class="text-muted-foreground block truncate text-xs">
            群聊机器人管理后台
          </span>
        </span>
        <IconifyIcon
          icon="lucide:chevrons-up-down"
          class="text-muted-foreground size-4 shrink-0"
        />
      </template>
    </button>

    <template #overlay>
      <div
        class="bg-popover border-border max-h-[60vh] w-60 overflow-y-auto rounded-md border p-1 shadow-md"
      >
        <button
          v-for="ws in workspaces"
          :key="ws.path"
          type="button"
          class="hover:bg-accent flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors"
          :class="
            ws.path === active?.path ? 'text-primary' : 'text-foreground'
          "
          @click="pick(ws)"
        >
          <IconifyIcon :icon="(ws.icon as any) || 'lucide:square'" class="size-4 shrink-0" />
          <span class="flex-1 truncate">{{ ws.name }}</span>
        </button>
      </div>
    </template>
  </Dropdown>
</template>
