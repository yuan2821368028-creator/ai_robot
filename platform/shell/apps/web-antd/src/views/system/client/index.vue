<script setup lang="ts">
import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page, useVbenModal } from '@vben/common-ui';

import { Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { getClients } from '#/api/admin';

import ClientDetailModal from './client-detail-modal.vue';
import { columns, querySchema } from './data';

const TYPE: Record<string, { color: string; text: string }> = {
  SPA: { color: 'blue', text: '单页应用' },
  Native: { color: 'cyan', text: '原生应用' },
  Traditional: { color: 'geekblue', text: '传统 Web' },
  MachineToMachine: { color: 'purple', text: '机器对机器(M2M)' },
};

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
        const arr = await getClients();
        const q = (formValues.q ?? '').trim().toLowerCase();
        const filtered = q
          ? arr.filter(
              (item: any) =>
                item.name?.toLowerCase().includes(q) ||
                item.id?.toLowerCase().includes(q),
            )
          : arr;
        return { items: filtered, total: filtered.length };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'system-client-index',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ formOptions, gridOptions });

const [ClientDetailModalComp, modalApi] = useVbenModal({
  connectedComponent: ClientDetailModal,
});

function handleView(row: any) {
  modalApi.setData({ record: row });
  modalApi.open();
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi" />
    <BasicTable table-title="客户端管理">
      <template #type="{ row }">
        <Tag :color="TYPE[row.type]?.color">
          {{ TYPE[row.type]?.text ?? row.type }}
        </Tag>
      </template>
      <template #thirdParty="{ row }">
        <Tag :color="row.isThirdParty ? 'orange' : 'default'">
          {{ row.isThirdParty ? '是' : '否' }}
        </Tag>
      </template>
      <template #action="{ row }">
        <ghost-button @click.stop="handleView(row)">查看</ghost-button>
      </template>
    </BasicTable>
    <ClientDetailModalComp />
  </Page>
</template>
