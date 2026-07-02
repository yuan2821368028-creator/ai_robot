<script setup lang="ts">
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { message, Modal, Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { deleteMcpServer, listMcpServers } from '#/api/wecom-bot';

import McpDrawer from './mcp-drawer.vue';

const TRANSPORT_LABEL: Record<string, string> = {
  http: 'HTTP',
  sse: 'SSE',
  stdio: 'stdio',
};

const gridOptions: VxeGridProps = {
  columns: [
    { type: 'seq', width: 50, title: '#' },
    { field: 'name', title: '名称', minWidth: 160 },
    { field: 'url', title: 'URL', minWidth: 240, showOverflow: true },
    {
      field: 'transport',
      title: '传输',
      width: 140,
      formatter: ({ cellValue }) =>
        TRANSPORT_LABEL[String(cellValue)] ?? cellValue,
    },
    { field: 'enabled', title: '启用', width: 90, slots: { default: 'enabled' } },
    { title: '操作', width: 150, fixed: 'right', slots: { default: 'action' } },
  ],
  height: 'auto',
  keepSource: true,
  pagerConfig: { enabled: false },
  proxyConfig: {
    ajax: {
      query: async () => {
        const arr = await listMcpServers();
        return { items: arr ?? [], total: arr?.length ?? 0 };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'wb-mcp',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ gridOptions });
const [McpDrawerComp, drawerApi] = useVbenDrawer({
  connectedComponent: McpDrawer,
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
    title: '删除 MCP 服务器',
    content: `确认删除「${row.name}」？`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: async () => {
      await deleteMcpServer(row.id);
      message.success('已删除');
      tableApi.reload();
    },
  });
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi">
      <a-button type="primary" @click="handleAdd">新增 MCP 服务器</a-button>
    </PageActions>
    <BasicTable table-title="MCP 服务器">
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
    <McpDrawerComp @reload="tableApi.reload()" />
  </Page>
</template>
