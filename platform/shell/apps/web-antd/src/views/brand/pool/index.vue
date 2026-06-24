<script setup lang="ts">
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page } from '@vben/common-ui';

import { Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { bffGet } from '#/api/bff';

const STATUS: Record<string, { color: string; text: string }> = {
  seed: { color: 'cyan', text: '种子' },
  pending: { color: 'gold', text: '待审' },
  approved: { color: 'green', text: '已批' },
  rejected: { color: 'red', text: '驳回' },
  archived: { color: 'default', text: '归档' },
};

const gridOptions: VxeGridProps = {
  columns: [
    { type: 'seq', width: 50, title: '#' },
    { field: 'slug', title: 'slug', width: 160 },
    { field: 'cn', title: '中文名', minWidth: 140 },
    { field: 'en', title: '英文名', minWidth: 140 },
    { field: 'category', title: '类目', width: 120 },
    { field: 'approval_status', title: '状态', width: 100, slots: { default: 'status' } },
    { field: 'created_at', title: '创建时间', width: 180 },
  ],
  height: 'auto',
  keepSource: true,
  pagerConfig: { enabled: false },
  proxyConfig: {
    ajax: {
      query: async () => {
        const arr = await bffGet<any[]>('/brand/brands');
        return { items: arr ?? [], total: arr?.length ?? 0 };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'geo-brands',
};

const [BasicTable] = useVbenVxeGrid({ gridOptions });
</script>

<template>
  <Page :auto-content-height="true">
    <BasicTable table-title="品牌库（空 = 还没提交品牌）">
      <template #status="{ row }">
        <Tag :color="STATUS[row.approval_status]?.color">
          {{ STATUS[row.approval_status]?.text ?? row.approval_status }}
        </Tag>
      </template>
    </BasicTable>
  </Page>
</template>
