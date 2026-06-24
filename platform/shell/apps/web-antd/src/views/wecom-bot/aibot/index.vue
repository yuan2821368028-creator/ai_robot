<script setup lang="ts">
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { message, Modal, Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { deleteAibot, listAibots } from '#/api/wecom-bot';

import AibotDrawer from './aibot-drawer.vue';

const gridOptions: VxeGridProps = {
  columns: [
    { type: 'seq', width: 50, title: '#' },
    { field: 'name', title: '名称', minWidth: 140 },
    { field: 'botId', title: 'BotID', minWidth: 200, showOverflow: true },
    { field: 'wsUrl', title: '长连接地址', minWidth: 240, showOverflow: true },
    { field: 'enabled', title: '启用', width: 90, slots: { default: 'enabled' } },
    { title: '操作', width: 150, fixed: 'right', slots: { default: 'action' } },
  ],
  height: 'auto',
  keepSource: true,
  pagerConfig: { enabled: false },
  proxyConfig: {
    ajax: {
      query: async () => {
        const arr = await listAibots();
        return { items: arr ?? [], total: arr?.length ?? 0 };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'wb-aibot',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ gridOptions });
const [AibotDrawerComp, drawerApi] = useVbenDrawer({
  connectedComponent: AibotDrawer,
});

function handleAdd() {
  drawerApi.setData({});
  drawerApi.open();
}

function handleEdit(row: any) {
  drawerApi.setData({ record: row });
  drawerApi.open();
}

function handleDelete(row: any) {
  Modal.confirm({
    title: '删除智能机器人',
    content: `确认删除「${row.name || row.id}」？`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: async () => {
      await deleteAibot(row.id);
      message.success('已删除');
      tableApi.reload();
    },
  });
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi">
      <a-button type="primary" @click="handleAdd">新增智能机器人</a-button>
    </PageActions>
    <BasicTable table-title="智能机器人(官方长连接,收@)">
      <template #enabled="{ row }">
        <Tag :color="row.enabled ? 'green' : 'default'">
          {{ row.enabled ? '启用' : '停用' }}
        </Tag>
      </template>
      <template #action="{ row }">
        <ghost-button @click="handleEdit(row)">编辑</ghost-button>
        <ghost-button danger @click.stop="handleDelete(row)">删除</ghost-button>
      </template>
    </BasicTable>
    <AibotDrawerComp @reload="tableApi.reload()" />
  </Page>
</template>
