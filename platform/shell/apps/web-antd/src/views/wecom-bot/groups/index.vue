<script setup lang="ts">
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { message, Modal, Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { deleteGroup, listGroups } from '#/api/wecom-bot';

import GroupDrawer from './group-drawer.vue';

const REPLY_MODE: Record<string, { color: string; text: string }> = {
  command_only: { color: 'green', text: '命令' },
  mention_only: { color: 'blue', text: '仅@' },
  silent: { color: 'default', text: '静默' },
};

const gridOptions: VxeGridProps = {
  columns: [
    { type: 'seq', width: 50, title: '#' },
    { field: 'id', title: '群 ID', minWidth: 150, showOverflow: true },
    { field: 'name', title: '群名称', minWidth: 140 },
    { field: 'persona', title: '人设', minWidth: 180, showOverflow: true },
    { field: 'kbCollection', title: '知识库', width: 140 },
    { field: 'replyMode', title: '回复模式', width: 110, slots: { default: 'replyMode' } },
    { field: 'enabled', title: '启用', width: 90, slots: { default: 'enabled' } },
    { title: '操作', width: 150, fixed: 'right', slots: { default: 'action' } },
  ],
  height: 'auto',
  keepSource: true,
  pagerConfig: { enabled: false },
  proxyConfig: {
    ajax: {
      query: async () => {
        const arr = await listGroups();
        return { items: arr ?? [], total: arr?.length ?? 0 };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'wb-groups',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ gridOptions });
const [GroupDrawerComp, drawerApi] = useVbenDrawer({
  connectedComponent: GroupDrawer,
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
    title: '删除群',
    content: `确认删除「${row.name}」？`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: async () => {
      await deleteGroup(row.id);
      message.success('已删除');
      tableApi.reload();
    },
  });
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi">
      <a-button type="primary" @click="handleAdd">新增群</a-button>
    </PageActions>
    <BasicTable table-title="群管理">
      <template #replyMode="{ row }">
        <Tag :color="REPLY_MODE[row.replyMode]?.color">
          {{ REPLY_MODE[row.replyMode]?.text ?? row.replyMode }}
        </Tag>
      </template>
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
    <GroupDrawerComp @reload="tableApi.reload()" />
  </Page>
</template>
