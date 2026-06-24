<script setup lang="ts">
import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { getConfigList } from '#/api/admin';

import { columns, querySchema } from './data';
import { formatConfigValue } from './config';
import ParamsDrawer from './params-drawer.vue';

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
      query: async (_page, formValues: Record<string, any> = {}) => {
        const arr = await getConfigList();
        const keyword = formValues.keyword?.trim();
        const filtered = keyword
          ? arr.filter((item) => item.key.includes(keyword))
          : arr;
        return { items: filtered.map((item) => ({ ...item, value: formatConfigValue(item.key, item.value) })), total: filtered.length };
      },
    },
  },
  rowConfig: { keyField: 'key' },
  id: 'system-params-index',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ formOptions, gridOptions });

const [ParamsDrawerComp, drawerApi] = useVbenDrawer({
  connectedComponent: ParamsDrawer,
});

function handleAdd() {
  drawerApi.setData({});
  drawerApi.open();
}

function handleEdit(row: { key: string; value: unknown }) {
  drawerApi.setData({ record: row });
  drawerApi.open();
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi">
      <a-button type="primary" @click="handleAdd">新增</a-button>
    </PageActions>
    <BasicTable table-title="参数设置">
      <template #action="{ row }">
        <ghost-button @click="handleEdit(row)">编辑</ghost-button>
      </template>
    </BasicTable>
    <ParamsDrawerComp @reload="tableApi.query()" />
  </Page>
</template>
