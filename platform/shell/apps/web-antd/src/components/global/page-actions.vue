<script setup lang="ts">
import {
  nextTick,
  onActivated,
  onBeforeUnmount,
  onDeactivated,
  onMounted,
  ref,
  watch,
} from 'vue';

import { IconifyIcon } from '@vben/icons';

// 顶栏页面级操作区（投送到面包屑右侧 #page-actions，见 layouts/basic.vue）。
// - 传 gridApi（列表页的 tableApi）时，自动在按钮左侧补「筛选」开关 + 计数徽标，学 ERPNext。
// - mounted 门控：首次挂载时布局 DOM 尚未入 document，teleport 目标找不到；onMounted 后整棵树已 attach。
// - active：keep-alive 缓存页后台仍挂载，停用时禁用 teleport，按钮随缓存页一起隐藏，避免串台。
const props = defineProps<{ gridApi?: any }>();

const mounted = ref(false);
const active = ref(true);
onMounted(() => (mounted.value = true));
onActivated(() => (active.value = true));
onDeactivated(() => (active.value = false));

const hasSearchForm = ref(false);
const showForm = ref(true);
const filterCount = ref(0);

function countFilled(v: Record<string, any> | null | undefined) {
  if (!v) return 0;
  return Object.values(v).filter(
    (x) =>
      x !== undefined &&
      x !== null &&
      x !== '' &&
      !(Array.isArray(x) && x.length === 0),
  ).length;
}

let unsubStore: (() => void) | undefined;
let stopValues: (() => void) | undefined;

// 显隐状态走 grid store（toggleSearchForm 即 setState，会触发订阅）。
// @tanstack/store 的 subscribe 返回 { unsubscribe }，不是函数 → 归一成 cleanup fn，
// 否则卸载时当函数调用会抛错、连带 Vue vdom 崩、页面切不动。
function bindStore(api: any) {
  const sync = () => {
    showForm.value = api.state?.showSearchForm ?? true;
    hasSearchForm.value = !!api.state?.formOptions;
  };
  sync();
  const sub = api.store.subscribe(sync);
  return typeof sub === 'function' ? sub : () => sub?.unsubscribe?.();
}

// 计数走 form.values（响应式）。form 由 grid 子组件挂载，晚于本组件，
// latestSubmissionValues 又不经 store，所以等 form ready 再建深 watch 实时计数。
async function bindFilterCount(api: any) {
  for (let i = 0; i < 30 && !api?.formApi?.form?.values; i++) await nextTick();
  if (!api?.formApi?.form?.values) return;
  return watch(
    () => api.formApi.form.values,
    (v: Record<string, any>) => (filterCount.value = countFilled(v)),
    { deep: true, immediate: true },
  );
}

watch(
  () => props.gridApi,
  async (api) => {
    unsubStore?.();
    stopValues?.();
    filterCount.value = 0;
    if (!api?.store) return;
    unsubStore = bindStore(api);
    stopValues = await bindFilterCount(api);
  },
  { immediate: true },
);
onBeforeUnmount(() => {
  unsubStore?.();
  stopValues?.();
});

function toggleFilter() {
  props.gridApi?.toggleSearchForm();
}
</script>

<template>
  <Teleport v-if="mounted" to="#page-actions" :disabled="!active">
    <button
      v-if="gridApi && hasSearchForm"
      type="button"
      class="text-muted-foreground hover:bg-accent hover:text-foreground flex h-8 items-center gap-1.5 rounded-md px-2 text-sm transition-colors"
      :class="showForm ? 'bg-accent text-foreground' : ''"
      @click="toggleFilter"
    >
      <IconifyIcon icon="lucide:list-filter" class="size-4" />
      <span>筛选</span>
      <span
        v-if="filterCount"
        class="bg-primary text-primary-foreground ml-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-xs leading-none"
      >
        {{ filterCount }}
      </span>
    </button>
    <slot />
  </Teleport>
</template>
