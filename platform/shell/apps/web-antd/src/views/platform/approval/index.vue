<script setup lang="ts">
import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

import { ref } from 'vue';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { listInstances, myApprovalTasks } from '#/api/approval';

import ApprovalCreateDrawer from './approval-create-drawer.vue';
import ApprovalDetailDrawer from './approval-detail-drawer.vue';
import ApprovalFlowsDrawer from './approval-flows-drawer.vue';
import { columns, querySchema, STATE_TAG } from './data';

const currentScope = ref<'all' | 'initiated' | 'todo'>('todo');

const formOptions: VbenFormProps = {
  commonConfig: { labelWidth: 60, componentProps: { allowClear: true } },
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
        const scope = formValues.scope ?? 'todo';
        currentScope.value = scope;
        const arr =
          scope === 'todo'
            ? await myApprovalTasks()
            : await listInstances({ initiated: scope === 'initiated' });
        return { items: arr, total: arr.length };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'platform-approval-index',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ formOptions, gridOptions });

const [CreateDrawer, createApi] = useVbenDrawer({ connectedComponent: ApprovalCreateDrawer });
const [DetailDrawer, detailApi] = useVbenDrawer({ connectedComponent: ApprovalDetailDrawer });
const [FlowsDrawer, flowsApi] = useVbenDrawer({ connectedComponent: ApprovalFlowsDrawer });

function openDetail(row: any) {
  detailApi.setData(
    currentScope.value === 'todo'
      ? { instanceId: row.instanceId, taskId: row.id }
      : { instanceId: row.id, taskId: null },
  );
  detailApi.open();
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi">
      <a-button @click="flowsApi.open()">流程配置</a-button>
      <a-button type="primary" @click="createApi.open()">发起审批</a-button>
    </PageActions>
    <BasicTable table-title="审批中心">
      <template #state="{ row }">
        <Tag v-if="row.state" :color="STATE_TAG[row.state]?.color">
          {{ STATE_TAG[row.state]?.text ?? row.state }}
        </Tag>
        <Tag v-else color="gold">待办：{{ row.nodeName }}</Tag>
      </template>
      <template #action="{ row }">
        <ghost-button @click.stop="openDetail(row)">
          {{ currentScope === 'todo' ? '审批' : '详情' }}
        </ghost-button>
      </template>
    </BasicTable>
    <CreateDrawer @reload="tableApi.query()" />
    <DetailDrawer @reload="tableApi.query()" />
    <FlowsDrawer />
  </Page>
</template>
