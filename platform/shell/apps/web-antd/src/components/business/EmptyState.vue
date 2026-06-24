<script setup lang="ts">
/**
 * 统一空状态。固定使用简洁插画 + 一致间距，支持描述文案与可选 CTA。
 * 用法：
 *   <EmptyState description="还没有里程碑">
 *     <Button type="primary" @click="add">添加里程碑</Button>
 *   </EmptyState>
 */
import { Empty } from 'ant-design-vue';

withDefaults(
  defineProps<{
    description?: string;
    /** 纵向留白档位 */
    size?: 'lg' | 'md' | 'sm';
  }>(),
  { description: '暂无数据', size: 'md' },
);

const PAD = { sm: 'py-6', md: 'py-10', lg: 'py-16' } as const;
</script>

<template>
  <div :class="PAD[size]" class="flex flex-col items-center">
    <Empty :image="Empty.PRESENTED_IMAGE_SIMPLE" :description="description" />
    <div v-if="$slots.default" class="mt-4 flex items-center gap-2">
      <slot />
    </div>
  </div>
</template>
