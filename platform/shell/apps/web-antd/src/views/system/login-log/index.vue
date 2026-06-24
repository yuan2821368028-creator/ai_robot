<script setup lang="ts">
import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page, useVbenModal } from '@vben/common-ui';

import { Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { getLoginLogs } from '#/api/admin';

import loginLogDetailModal from './login-log-detail-modal.vue';
import { columns, querySchema } from './data';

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
  pagerConfig: { enabled: false },
  proxyConfig: {
    ajax: {
      query: async () => {
        const arr = await getLoginLogs();
        return { items: arr, total: arr.length };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'system-login-log-index',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ formOptions, gridOptions });

const [LoginLogDetailModal, modalApi] = useVbenModal({
  connectedComponent: loginLogDetailModal,
});

function handlePreview(row: any) {
  modalApi.setData(row);
  modalApi.open();
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi" />
    <BasicTable table-title="登录日志">
      <template #result="{ row }">
        <Tag :color="row.result === 'Success' ? 'green' : 'red'">
          {{ row.result === 'Success' ? '成功' : '失败' }}
        </Tag>
      </template>
      <template #action="{ row }">
        <ghost-button @click.stop="handlePreview(row)">查看</ghost-button>
      </template>
    </BasicTable>
    <LoginLogDetailModal />
  </Page>
</template>
