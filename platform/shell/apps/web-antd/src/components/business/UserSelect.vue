<script setup lang="ts">
/**
 * 按姓名搜人的用户选择器。值是 logto_id，展示「姓名 · 部门/职位」，远程搜索 /hr/users/search。
 * 替代各处让用户手填 logto_id 的输入框。
 */
import { computed, onMounted, ref, watch } from 'vue';

import { Select } from 'ant-design-vue';

import { searchUsers } from '#/api/hr';

// 与 PersonCell 同一套姓名 hash 配色，下拉项左侧小头像用
const AVATAR_PALETTE = [
  '#7C8CDE',
  '#5FB6A8',
  '#E2956B',
  '#C98BB8',
  '#6FA8DC',
  '#A4B86A',
  '#D98A8A',
  '#8FA1B3',
  '#B09FCB',
  '#5FA8A0',
];

function hashOf(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h << 5) - h + s.charCodeAt(i);
    h |= 0;
  }
  return Math.abs(h);
}

function avatarColor(name: string): string {
  const n = (name ?? '').replace(/\s+/g, '');
  return n ? AVATAR_PALETTE[hashOf(n) % AVATAR_PALETTE.length]! : '#BFBFBF';
}

function avatarText(name: string): string {
  const n = (name ?? '').replace(/\s+/g, '');
  if (!n) return '?';
  if (/[一-龥]/.test(n)) return n.slice(-1);
  const m = n.match(/[A-Za-z]/);
  return m ? m[0]!.toUpperCase() : n.slice(-2);
}

const props = withDefaults(
  defineProps<{
    value?: string;
    placeholder?: string;
    allowClear?: boolean;
    width?: number | string;
  }>(),
  { value: '', placeholder: '搜索姓名…', allowClear: true, width: 240 },
);
const emit = defineEmits<{
  (e: 'update:value', v: string): void;
  // change 第二参带选中项姓名，方便调用方在 tag/回显里展示名字而非 id
  (e: 'change', v: string, name?: string): void;
}>();

interface UserOpt {
  value: string;
  label: string;
  name: string;
  sub?: string;
}

const inner = ref<string | undefined>(props.value || undefined);
const options = ref<UserOpt[]>([]);
const fetching = ref(false);
const touched = ref(false);

// 空态文案：没搜过提示去搜，搜过无果提示无匹配（避免一上来就灌满人名）。
const notFound = computed(() =>
  fetching.value ? '搜索中…' : touched.value ? '无匹配用户' : '输入姓名搜索',
);

const toOpt = (u: { id: string; name: string; jobTitle?: string; dept?: string }): UserOpt => ({
  value: u.id,
  label: u.name,
  name: u.name,
  sub: [u.dept, u.jobTitle].filter(Boolean).join(' · '),
});

const dropdownStyle = computed(() => ({ minWidth: '260px' }));

let seq = 0;
async function onSearch(kw: string) {
  touched.value = true;
  const my = ++seq;
  fetching.value = true;
  try {
    const rows = await searchUsers(kw, 20);
    if (my === seq) options.value = rows.map(toOpt);
  } finally {
    if (my === seq) fetching.value = false;
  }
}

function onChange(v: unknown) {
  const id = (v as string) ?? '';
  inner.value = id || undefined;
  emit('update:value', id);
  emit('change', id, options.value.find((o) => o.value === id)?.name);
}

// 外部已有值（如编辑回填）：拉一次该用户，保证 label 能显示姓名而非 id
watch(
  () => props.value,
  (v) => {
    inner.value = v || undefined;
    if (v && !options.value.some((o) => o.value === v)) void onSearch('');
  },
);

onMounted(() => {
  // 仅在有初值(编辑回填)时拉一次以解析姓名；新建时不预灌人名列表。
  if (props.value) void onSearch('');
});
</script>

<template>
  <Select
    v-model:value="inner"
    show-search
    :filter-option="false"
    :options="options"
    :loading="fetching"
    :allow-clear="allowClear"
    :placeholder="placeholder"
    :style="{ width: typeof width === 'number' ? `${width}px` : width }"
    :dropdown-match-select-width="false"
    :dropdown-style="dropdownStyle"
    :not-found-content="notFound"
    option-label-prop="label"
    @search="onSearch"
    @change="onChange"
  >
    <template #option="{ name, sub }">
      <div class="user-select-option flex items-center gap-2">
        <span
          class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] font-medium leading-none text-white"
          :style="{ backgroundColor: avatarColor(name) }"
        >
          {{ avatarText(name) }}
        </span>
        <span class="min-w-0 flex-1 truncate" :title="name">{{ name }}</span>
        <span
          v-if="sub"
          class="text-muted-foreground shrink-0 truncate text-xs"
          :title="sub"
          >{{ sub }}</span
        >
      </div>
    </template>
  </Select>
</template>

<style scoped>
/* 限制下拉项最大宽度并截断，避免外国长名撑破下拉框 */
.user-select-option {
  max-width: 360px;
}
.user-select-option > span:last-child {
  max-width: 140px;
}
</style>
