<script setup lang="ts">
/**
 * 人员单元格：圆形姓名头像 + 姓名文本(+ 部门/职位)。
 * 只有 id 没有 name 时显示「未知用户」，避免裸 logto_id 进界面。
 */
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    name?: string;
    dept?: string;
    jobTitle?: string;
    id?: string;
    size?: number;
  }>(),
  { size: 24 },
);

// 柔和色板：稳定 hash 取色，同名永远同色
const PALETTE = [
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

const trimmedName = computed(() => (props.name ?? '').replace(/\s+/g, ''));
const hasName = computed(() => trimmedName.value.length > 0);

const bgColor = computed(() =>
  hasName.value ? PALETTE[hashOf(trimmedName.value) % PALETTE.length] : '#BFBFBF',
);

// 头像文字：中文取后 1 字、英文取首字母；其它取后 1-2 字符
const initials = computed(() => {
  if (!hasName.value) return '?';
  const n = trimmedName.value;
  if (/[一-龥]/.test(n)) return n.slice(-1);
  const m = n.match(/[A-Za-z]/);
  if (m) return m[0]!.toUpperCase();
  return n.slice(-2);
});

const sub = computed(() =>
  [props.dept, props.jobTitle].filter(Boolean).join(' · '),
);

const displayName = computed(() => (hasName.value ? props.name : '未知用户'));
const textTitle = computed(() => (hasName.value ? props.name : props.id));

const avatarStyle = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  backgroundColor: bgColor.value,
  fontSize: `${Math.max(10, Math.round(props.size * 0.42))}px`,
}));
</script>

<template>
  <span class="inline-flex items-center gap-2" :title="textTitle">
    <span
      class="inline-flex shrink-0 items-center justify-center rounded-full font-medium leading-none text-white"
      :style="avatarStyle"
    >
      {{ initials }}
    </span>
    <span>{{ displayName }}</span>
    <span v-if="sub" class="text-muted-foreground text-xs">· {{ sub }}</span>
  </span>
</template>
