<script setup lang="ts">
import { onMounted, ref } from 'vue';

import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { message, Modal, Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { deleteTask, listGroups, listTasks } from '#/api/wecom-bot';

import TaskDrawer from './task-drawer.vue';

// 群 id → 名称映射，用于表格列展示
const groupNames = ref<Record<string, string>>({});

const TASK_TYPE: Record<string, string> = {
  daily_summary: '每日汇总',
  mcp_query: 'MCP 查询',
  broadcast: '广播',
};

const gridOptions: VxeGridProps = {
  columns: [
    { type: 'seq', width: 50, title: '#' },
    { field: 'id', title: '任务 ID', minWidth: 160 },
    { field: 'groupId', title: '目标群', minWidth: 140, slots: { default: 'group' } },
    { field: 'cron', title: 'Cron', width: 160 },
    { field: 'type', title: '类型', width: 120, slots: { default: 'type_col' } },
    { field: 'enabled', title: '启用', width: 90, slots: { default: 'enabled' } },
    { title: '操作', width: 150, fixed: 'right', slots: { default: 'action' } },
  ],
  height: 'auto',
  keepSource: true,
  pagerConfig: { enabled: false },
  proxyConfig: {
    ajax: {
      query: async () => {
        const arr = await listTasks();
        return { items: arr ?? [], total: arr?.length ?? 0 };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'wb-tasks',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ gridOptions });
const [TaskDrawerComp, drawerApi] = useVbenDrawer({
  connectedComponent: TaskDrawer,
});

onMounted(async () => {
  try {
    const groups = await listGroups();
    groupNames.value = Object.fromEntries(
      groups.map((g) => [g.id, g.name ?? g.id]),
    );
  } catch {
    // ignore
  }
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
    title: '删除任务',
    content: `确认删除「${row.id}」？`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: async () => {
      await deleteTask(row.id);
      message.success('已删除');
      tableApi.reload();
    },
  });
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi">
      <a-button type="primary" @click="handleAdd">新增任务</a-button>
    </PageActions>
    <BasicTable table-title="定时任务">
      <template #group="{ row }">
        {{ groupNames[row.groupId] ?? row.groupId ?? '—' }}
      </template>
      <template #type_col="{ row }">
        {{ TASK_TYPE[row.type] ?? row.type }}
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
    <TaskDrawerComp @reload="tableApi.reload()" />
  </Page>
</template>
