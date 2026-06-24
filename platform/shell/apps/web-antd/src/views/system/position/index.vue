<script setup lang="ts">
import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';
import type { Position } from '#/api/admin';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { message, Popconfirm, Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { deletePosition, getPositions } from '#/api/admin';

import { columns, querySchema } from './data';
import PositionDrawer from './position-drawer.vue';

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
        const arr = await getPositions();
        const filtered = arr.filter((item) => {
          if (formValues.name && !item.name.includes(formValues.name)) return false;
          if (formValues.code && !item.code.includes(formValues.code)) return false;
          if (formValues.status && item.status !== formValues.status) return false;
          return true;
        });
        return { items: filtered, total: filtered.length };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'system-position-index',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ formOptions, gridOptions });

const [PositionDrawerComp, drawerApi] = useVbenDrawer({
  connectedComponent: PositionDrawer,
});

function handleAdd() {
  drawerApi.setData({});
  drawerApi.open();
}

function handleEdit(row: Position) {
  drawerApi.setData({ record: row });
  drawerApi.open();
}

async function handleDelete(row: Position) {
  await deletePosition(row.id);
  message.success('已删除');
  await tableApi.query();
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi">
      <a-button type="primary" @click="handleAdd">新增</a-button>
    </PageActions>
    <BasicTable table-title="岗位列表">
      <template #status="{ row }">
        <Tag :color="(row as Position).status === 'active' ? 'green' : 'default'">
          {{ (row as Position).status === 'active' ? '启用' : '禁用' }}
        </Tag>
      </template>
      <template #action="{ row }">
        <ghost-button @click="handleEdit(row as Position)">编辑</ghost-button>
        <Popconfirm title="确认删除该岗位？" placement="left" @confirm="handleDelete(row as Position)">
          <ghost-button danger @click.stop="">删除</ghost-button>
        </Popconfirm>
      </template>
    </BasicTable>
    <PositionDrawerComp @reload="tableApi.query()" />
  </Page>
</template>
