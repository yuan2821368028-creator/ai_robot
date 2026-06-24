<script setup lang="ts">
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page } from '@vben/common-ui';

import { Button, message, Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { bffGet, bffPost } from '#/api/bff';

const TEST: Record<string, { color: string; text: string }> = {
  ok: { color: 'green', text: '通过' },
  fail: { color: 'red', text: '失败' },
  untested: { color: 'default', text: '未测' },
};

const gridOptions: VxeGridProps = {
  columns: [
    { type: 'seq', width: 50, title: '#' },
    { field: 'engineId', title: '引擎', minWidth: 150 },
    { field: 'region', title: '区域', width: 80 },
    { field: 'provider', title: '厂商', width: 120 },
    { field: 'description_zh', title: '说明', minWidth: 220, showOverflow: true },
    { field: 'enabled', title: '启用', width: 80, slots: { default: 'enabled' } },
    { field: 'keyConfigured', title: '密钥', width: 90, slots: { default: 'key' } },
    { field: 'lastTestStatus', title: '连通', width: 90, slots: { default: 'test' } },
    { title: '操作', width: 90, fixed: 'right', slots: { default: 'action' } },
  ],
  height: 'auto',
  keepSource: true,
  pagerConfig: { enabled: false },
  proxyConfig: {
    ajax: {
      query: async () => {
        const arr = await bffGet<any[]>('/engine/engines');
        return { items: arr ?? [], total: arr?.length ?? 0 };
      },
    },
  },
  rowConfig: { keyField: 'engineId' },
  id: 'geo-engines',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ gridOptions });

async function handleTest(row: any) {
  message.loading({ content: `测试 ${row.engineId} …`, key: 't' });
  try {
    const r = await bffPost<{ ok: boolean; error?: string }>(
      '/engine/engines/test',
      { engineId: row.engineId },
    );
    if (r.ok) message.success({ content: '连通正常', key: 't' });
    else message.error({ content: `失败: ${(r.error ?? '').slice(0, 80)}`, key: 't' });
  } catch (error) {
    message.error({ content: String(error), key: 't' });
  }
  tableApi.query();
}
</script>

<template>
  <Page :auto-content-height="true">
    <BasicTable table-title="LLM 引擎（20）">
      <template #enabled="{ row }">
        <Tag :color="row.enabled ? 'green' : 'default'">
          {{ row.enabled ? '启用' : '停用' }}
        </Tag>
      </template>
      <template #key="{ row }">
        <Tag :color="row.keyConfigured ? 'blue' : 'default'">
          {{ row.keyConfigured ? '已配' : '未配' }}
        </Tag>
      </template>
      <template #test="{ row }">
        <Tag :color="TEST[row.lastTestStatus]?.color">
          {{ TEST[row.lastTestStatus]?.text ?? row.lastTestStatus }}
        </Tag>
      </template>
      <template #action="{ row }">
        <Button type="link" size="small" @click="handleTest(row)">测试</Button>
      </template>
    </BasicTable>
  </Page>
</template>
