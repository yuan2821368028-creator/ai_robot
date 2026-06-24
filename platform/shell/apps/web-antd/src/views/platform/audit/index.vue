<script setup lang="ts">
import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { bffGet } from '#/api/bff';

import auditPreviewDrawer from './audit-preview-drawer.vue';
import { columns, querySchema } from './data';

const KIND: Record<string, { color: string; text: string }> = {
  user: { color: 'blue', text: '用户' },
  'service-account': { color: 'purple', text: '服务账号' },
};

const formOptions: VbenFormProps = {
  commonConfig: {
    labelWidth: 70,
    componentProps: { allowClear: true },
  },
  schema: querySchema(),
  wrapperClass: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4',
};

const gridOptions: VxeGridProps = {
  columns,
  height: 'auto',
  keepSource: true,
  pagerConfig: {},
  proxyConfig: {
    ajax: {
      query: async ({ page }, formValues: Record<string, any> = {}) => {
        const qs = new URLSearchParams();
        qs.set('limit', String(page.pageSize));
        qs.set('offset', String((page.currentPage - 1) * page.pageSize));
        if (formValues.q) qs.set('q', formValues.q);
        return await bffGet<{ items: any[]; total: number }>(`/audit?${qs}`);
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'platform-audit-index',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ formOptions, gridOptions });

const [AuditPreviewDrawer, drawerApi] = useVbenDrawer({
  connectedComponent: auditPreviewDrawer,
});

function handlePreview(row: any) {
  drawerApi.setData({ record: row });
  drawerApi.open();
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi" />
    <BasicTable table-title="操作日志列表">
      <template #kind="{ row }">
        <Tag :color="KIND[row.actorKind]?.color">
          {{ KIND[row.actorKind]?.text ?? row.actorKind }}
        </Tag>
      </template>
      <template #method="{ row }">
        <Tag color="orange">{{ row.method }}</Tag>
      </template>
      <template #status="{ row }">
        <Tag :color="row.status >= 400 ? 'red' : 'green'">{{ row.status }}</Tag>
      </template>
      <template #action="{ row }">
        <ghost-button @click.stop="handlePreview(row)">预览</ghost-button>
      </template>
    </BasicTable>
    <AuditPreviewDrawer />
  </Page>
</template>
