<script setup lang="ts">
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page } from '@vben/common-ui';

import { Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { bffGet } from '#/api/bff';

const STATUS: Record<string, { color: string; text: string }> = {
  sent: { color: 'green', text: '已发送' },
  pending: { color: 'gold', text: '待发送' },
  failed: { color: 'red', text: '失败' },
};

const gridOptions: VxeGridProps = {
  columns: [
    { type: 'seq', width: 50, title: '#' },
    { field: 'title', title: '标题', minWidth: 160 },
    { field: 'body', title: '内容', minWidth: 220 },
    { field: 'channel', title: '渠道', width: 100 },
    { field: 'recipient', title: '接收人', width: 140 },
    { field: 'status', title: '状态', width: 100, slots: { default: 'status' } },
    { field: 'createTime', title: '时间', width: 170 },
  ],
  height: 'auto',
  keepSource: true,
  pagerConfig: { enabled: false },
  proxyConfig: {
    ajax: {
      query: async () => {
        const arr = await bffGet<any[]>('/notifications');
        return { items: arr ?? [], total: arr?.length ?? 0 };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'platform-notifications',
};

const [BasicTable] = useVbenVxeGrid({ gridOptions });
</script>

<template>
  <Page :auto-content-height="true">
    <BasicTable table-title="通知中心">
      <template #status="{ row }">
        <Tag :color="STATUS[row.status]?.color">
          {{ STATUS[row.status]?.text ?? row.status }}
        </Tag>
      </template>
    </BasicTable>
  </Page>
</template>
