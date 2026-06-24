<script setup lang="ts">
import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';
import type { Role } from '#/api/admin';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { message, Popconfirm, Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { deleteRole, getRoles } from '#/api/admin';

import { columns, querySchema } from './data';
import RoleDrawer from './role-drawer.vue';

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
        const arr = await getRoles(formValues.name || formValues.key);
        const filtered = arr.filter((item) => {
          if (formValues.name && !item.name.includes(formValues.name))
            return false;
          if (formValues.key && !item.key.includes(formValues.key))
            return false;
          return true;
        });
        return { items: filtered, total: filtered.length };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'system-role-index',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ formOptions, gridOptions });

const [RoleDrawerComp, drawerApi] = useVbenDrawer({
  connectedComponent: RoleDrawer,
});

function handleAdd() {
  drawerApi.setData({});
  drawerApi.open();
}

function handleEdit(row: Role) {
  drawerApi.setData({ record: row });
  drawerApi.open();
}

async function handleDelete(row: Role) {
  await deleteRole(row.id);
  message.success('已删除');
  await tableApi.query();
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi">
      <a-button type="primary" @click="handleAdd">新增角色</a-button>
    </PageActions>
    <BasicTable table-title="角色列表">
      <template #status="{ row }">
        <Tag :color="(row as Role).status === 'active' ? 'green' : 'default'">
          {{ (row as Role).status === 'active' ? '已启用' : '已禁用' }}
        </Tag>
      </template>
      <template #action="{ row }">
        <ghost-button @click="handleEdit(row as Role)">
          {{ (row as Role).builtin ? '查看' : '编辑' }}
        </ghost-button>
        <Popconfirm
          v-if="!(row as Role).builtin"
          title="确认删除该角色？"
          placement="left"
          @confirm="handleDelete(row as Role)"
        >
          <ghost-button danger @click.stop="">删除</ghost-button>
        </Popconfirm>
        <Tag v-else color="blue">内置</Tag>
      </template>
    </BasicTable>
    <RoleDrawerComp @reload="tableApi.query()" />
  </Page>
</template>
