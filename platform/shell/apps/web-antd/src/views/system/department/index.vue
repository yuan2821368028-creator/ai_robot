<script setup lang="ts">
import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';
import type { Dept } from '#/api/admin';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { message, Popconfirm } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { deleteDepartment, getDepartments } from '#/api/admin';

import { columns, querySchema } from './data';
import DepartmentDrawer from './department-drawer.vue';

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
        const tree = await getDepartments();
        const filtered = filterTree(tree, formValues);
        return { items: filtered, total: filtered.length };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  treeConfig: {
    transform: false,
    childrenField: 'children',
    expandAll: true,
  },
  scrollY: { enabled: false, gt: 0 },
  id: 'system-department-index',
};

function filterTree(nodes: Dept[], formValues: Record<string, any>): Dept[] {
  if (!formValues.name && !formValues.status) return nodes;
  return nodes
    .map((node) => {
      const children = node.children ? filterTree(node.children, formValues) : [];
      const match =
        (!formValues.name || node.name.includes(formValues.name)) &&
        (!formValues.status || node.status === formValues.status);
      if (match || children.length > 0) {
        return { ...node, children };
      }
      return null;
    })
    .filter(Boolean) as Dept[];
}

const [BasicTable, tableApi] = useVbenVxeGrid({ formOptions, gridOptions });

const [DepartmentDrawerComp, drawerApi] = useVbenDrawer({
  connectedComponent: DepartmentDrawer,
});

function handleAdd() {
  drawerApi.setData({});
  drawerApi.open();
}

function handleSubAdd(row: Dept) {
  drawerApi.setData({ pid: row.path });
  drawerApi.open();
}

function handleEdit(row: Dept) {
  drawerApi.setData({ record: row });
  drawerApi.open();
}

async function handleDelete(row: Dept) {
  try {
    await deleteDepartment(row.path);
    message.success('已删除');
    await tableApi.query();
  } catch {
    message.error('存在下级部门，不能删除');
  }
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi">
      <a-button type="primary" @click="handleAdd">新增</a-button>
    </PageActions>
    <BasicTable table-title="部门列表">
      <template #action="{ row }">
        <ghost-button @click="handleSubAdd(row as Dept)">新增下级</ghost-button>
        <ghost-button @click="handleEdit(row as Dept)">编辑</ghost-button>
        <Popconfirm title="确认删除该部门？" placement="left" @confirm="handleDelete(row as Dept)">
          <ghost-button danger @click.stop="">删除</ghost-button>
        </Popconfirm>
      </template>
    </BasicTable>
    <DepartmentDrawerComp @reload="tableApi.query()" />
  </Page>
</template>
