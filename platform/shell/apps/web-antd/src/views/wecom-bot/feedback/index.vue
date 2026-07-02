<script setup lang="ts">
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page } from '@vben/common-ui';

import { Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { listFeedback } from '#/api/wecom-bot';

const TYPE_META: Record<string, { color: string; text: string }> = {
  bug: { color: 'red', text: 'Bug' },
  suggestion: { color: 'blue', text: '建议' },
};

function formatTime(value?: string) {
  if (!value) return '';
  return new Date(value).toLocaleString();
}

const gridOptions: VxeGridProps = {
  columns: [
    { type: 'seq', width: 50, title: '#' },
    { field: 'createdAt', title: '时间', width: 180, formatter: ({ cellValue }) => formatTime(cellValue) },
    { field: 'type', title: '类型', width: 90, slots: { default: 'type' } },
    { field: 'groupName', title: '群', minWidth: 140, showOverflow: true },
    { field: 'reporterName', title: '反馈人', minWidth: 120, showOverflow: true },
    { field: 'rawContent', title: '原话', minWidth: 260, showOverflow: true },
    { field: 'hasImage', title: '图片', width: 80, slots: { default: 'hasImage' } },
    { field: 'imageSummary', title: '图片摘要', minWidth: 320, showOverflow: true },
  ],
  height: 'auto',
  keepSource: true,
  pagerConfig: { enabled: false },
  proxyConfig: {
    ajax: {
      query: async () => {
        const arr = await listFeedback({ limit: 200 });
        return { items: arr ?? [], total: arr?.length ?? 0 };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'wb-feedback',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ gridOptions });
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi">
      <a-button @click="tableApi.reload()">刷新</a-button>
    </PageActions>
    <BasicTable table-title="反馈记录">
      <template #type="{ row }">
        <Tag :color="TYPE_META[row.type]?.color">
          {{ TYPE_META[row.type]?.text ?? row.type }}
        </Tag>
      </template>
      <template #hasImage="{ row }">
        <Tag :color="row.hasImage ? 'green' : 'default'">
          {{ row.hasImage ? '有图' : '无图' }}
        </Tag>
      </template>
    </BasicTable>
  </Page>
</template>
