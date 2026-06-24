<script setup lang="ts">
import type { VxeGridProps } from '#/adapter/vxe-table';

import { ref } from 'vue';

import { Page } from '@vben/common-ui';

import { Button, Card, Input, message, Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { bffGet, bffPost } from '#/api/bff';

const STATUS: Record<string, { color: string; text: string }> = {
  queued: { color: 'gold', text: '排队' },
  running: { color: 'blue', text: '运行' },
  partial: { color: 'orange', text: '部分' },
  done: { color: 'green', text: '完成' },
  failed: { color: 'red', text: '失败' },
  expired: { color: 'default', text: '过期' },
};

const brandName = ref('');
const category = ref('');
const submitting = ref(false);

const gridOptions: VxeGridProps = {
  columns: [
    { type: 'seq', width: 50, title: '#' },
    { field: 'id', title: '诊断 ID', minWidth: 290 },
    { field: 'status', title: '状态', width: 100, slots: { default: 'status' } },
    { field: 'visibility_score', title: '可见度', width: 110, slots: { default: 'score' } },
    { field: 'created_at', title: '提交时间', width: 190 },
  ],
  height: 480,
  keepSource: true,
  pagerConfig: { enabled: false },
  proxyConfig: {
    ajax: {
      query: async () => {
        const arr = await bffGet<any[]>('/diagnose/list');
        return { items: arr ?? [], total: arr?.length ?? 0 };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'geo-diagnose',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ gridOptions });

async function submit() {
  if (brandName.value.trim().length < 2) {
    message.warning('品牌名至少 2 个字');
    return;
  }
  submitting.value = true;
  try {
    const r = await bffPost<{ cached: boolean; diagnosisId: string }>(
      '/diagnose/submit',
      { brandName: brandName.value.trim(), category: category.value.trim() || undefined },
    );
    message.success(r.cached ? '命中缓存' : `已入队: ${r.diagnosisId.slice(0, 8)}`);
    brandName.value = '';
    tableApi.query();
  } catch (error) {
    message.error(String(error));
  }
  submitting.value = false;
}
</script>

<template>
  <Page>
    <Card class="mb-3" title="发起免费诊断">
      <div class="flex flex-wrap items-center gap-2">
        <Input
          v-model:value="brandName"
          placeholder="品牌名（如 喜茶）"
          style="width: 220px"
          @press-enter="submit"
        />
        <Input v-model:value="category" placeholder="类目（可选）" style="width: 180px" />
        <Button type="primary" :loading="submitting" @click="submit">提交诊断</Button>
        <span class="text-gray-400">
          worker 需 LLM key 才出结果；当前会停在「排队」
        </span>
      </div>
    </Card>
    <BasicTable table-title="最近诊断">
      <template #status="{ row }">
        <Tag :color="STATUS[row.status]?.color">
          {{ STATUS[row.status]?.text ?? row.status }}
        </Tag>
      </template>
      <template #score="{ row }">
        <span v-if="row.visibility_score != null">
          {{ Math.round(Number(row.visibility_score) * 100) }}
        </span>
        <span v-else class="text-gray-300">—</span>
      </template>
    </BasicTable>
  </Page>
</template>
