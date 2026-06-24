<script setup lang="ts">
/**
 * 多选用户选择器。值是 logto_id 数组，远程搜索 /hr/users/search。
 * preload 用于编辑回填时把已选 id 的姓名喂进下拉项，避免只显示 id。
 */
import { ref, watch } from 'vue';

import { Select } from 'ant-design-vue';

import { searchUsers } from '#/api/hr';

const props = withDefaults(
  defineProps<{
    value?: string[];
    preload?: { label: string; value: string }[];
    placeholder?: string;
  }>(),
  { value: () => [], preload: () => [], placeholder: '搜索姓名…（可多选）' },
);
const emit = defineEmits<{ (e: 'update:value', v: string[]): void }>();

const inner = ref<string[]>([...(props.value ?? [])]);
const options = ref<{ label: string; value: string }[]>([...(props.preload ?? [])]);
const fetching = ref(false);

function mergeOptions(rows: { label: string; value: string }[]) {
  const map = new Map(options.value.map((o) => [o.value, o]));
  rows.forEach((o) => map.set(o.value, o));
  options.value = [...map.values()];
}

let seq = 0;
async function onSearch(kw: string) {
  if (!kw) return;
  const my = ++seq;
  fetching.value = true;
  try {
    const rows = await searchUsers(kw, 20);
    if (my === seq) mergeOptions(rows.map((u) => ({ label: u.name, value: u.id })));
  } finally {
    if (my === seq) fetching.value = false;
  }
}

function onChange(v: unknown) {
  inner.value = (v as string[]) ?? [];
  emit('update:value', inner.value);
}

watch(
  () => props.value,
  (v) => {
    inner.value = [...(v ?? [])];
  },
);
watch(
  () => props.preload,
  (p) => mergeOptions(p ?? []),
);
</script>

<template>
  <Select
    v-model:value="inner"
    mode="multiple"
    show-search
    :filter-option="false"
    :options="options"
    :loading="fetching"
    :placeholder="placeholder"
    :dropdown-match-select-width="false"
    not-found-content="输入姓名搜索"
    class="w-full"
    @search="onSearch"
    @change="onChange"
  />
</template>
