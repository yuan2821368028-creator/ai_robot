<script setup lang="ts">
import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page } from '@vben/common-ui';

import { message, Popconfirm, Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { forceLogout, getOnlineUsers } from '#/api/admin';

import { columns, querySchema } from './data';

const formOptions: VbenFormProps = {
  commonConfig: { labelWidth: 50, componentProps: { allowClear: true } },
  schema: querySchema,
  wrapperClass: 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
};

const gridOptions: VxeGridProps = {
  columns,
  height: 'auto',
  keepSource: true,
  pagerConfig: { enabled: false },
  proxyConfig: {
    ajax: {
      query: async (_p, formValues: Record<string, any> = {}) => {
        return await getOnlineUsers({
          account: formValues.account,
          ip: formValues.ip,
        });
      },
    },
  },
  rowConfig: { keyField: 'sub' },
  id: 'monitor-online-index',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ formOptions, gridOptions });

async function handleForceLogout(row: any) {
  await forceLogout(row.sub);
  message.success('已强制下线');
  await tableApi.query();
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi" />
    <BasicTable table-title="在线用户">
      <template #roles="{ row }">
        <Tag v-for="r in row.roles" :key="r" color="blue">{{ r }}</Tag>
      </template>
      <template #action="{ row }">
        <Popconfirm title="确认强制该会话下线？" @confirm="handleForceLogout(row)">
          <ghost-button danger @click.stop>强退</ghost-button>
        </Popconfirm>
      </template>
    </BasicTable>
  </Page>
</template>
