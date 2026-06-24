<script setup lang="ts">
import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { Popconfirm } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { deleteAnnouncement, getAnnouncements } from '#/api/admin';

import AnnouncementDrawer from './announcement-drawer.vue';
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
        const arr = await getAnnouncements();
        return { items: arr, total: arr.length };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'system-announcement-index',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ formOptions, gridOptions });

const [AnnouncementDrawerComp, drawerApi] = useVbenDrawer({
  connectedComponent: AnnouncementDrawer,
});

function handleAdd() {
  drawerApi.setData({});
  drawerApi.open();
}

function handleEdit(row: any) {
  drawerApi.setData({ record: row });
  drawerApi.open();
}

async function handleDelete(row: any) {
  await deleteAnnouncement(row.id);
  await tableApi.query();
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi">
      <a-button type="primary" @click="handleAdd">新增公告</a-button>
    </PageActions>
    <BasicTable table-title="通知公告">
      <template #action="{ row }">
        <ghost-button @click="handleEdit(row)">编辑</ghost-button>
        <Popconfirm title="确认删除该公告？" placement="left" @confirm="handleDelete(row)">
          <ghost-button danger @click.stop="">删除</ghost-button>
        </Popconfirm>
      </template>
    </BasicTable>
    <AnnouncementDrawerComp @reload="tableApi.query()" />
  </Page>
</template>
