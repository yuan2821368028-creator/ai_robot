<script setup lang="ts">
import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page } from '@vben/common-ui';

import { message, Modal, Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { bffGet } from '#/api/bff';
import { deleteFile, openFile } from '#/api/file';
import PersonCell from '#/components/business/PersonCell.vue';
import FileUpload from '#/components/business/FileUpload.vue';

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
      query: async (_page, formValues: Record<string, any> = {}) => {
        const arr = await bffGet<any[]>('/files');
        const q: string = (formValues.q ?? '').trim().toLowerCase();
        const items = q ? arr.filter((f) => f.filename?.toLowerCase().includes(q)) : arr;
        return { items, total: items.length };
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'platform-files-index',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ formOptions, gridOptions });

function onUploaded() {
  tableApi.reload();
}

// 删除按后端校验(仅上传者本人或 admin)；UI 不门控,避免 admin 权限列表缺项时误藏。
function handleDelete(row: any) {
  Modal.confirm({
    title: '删除文件',
    content: `确认删除「${row.filename}」？此操作不可恢复。`,
    okText: '删除',
    okType: 'danger',
    cancelText: '取消',
    onOk: async () => {
      try {
        await deleteFile(row.id);
        message.success('已删除');
        tableApi.reload();
      } catch {
        message.error('删除失败:可能无权(仅上传者本人或管理员可删)或文件不存在');
      }
    },
  });
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi">
      <FileUpload type="primary" @uploaded="onUploaded" />
    </PageActions>
    <BasicTable table-title="文件管理">
      <template #owner="{ row }">
        <PersonCell :name="row.ownerName ?? undefined" :id="row.owner" />
      </template>
      <template #uploaded="{ row }">
        <Tag :color="row.uploaded ? 'green' : 'default'">
          {{ row.uploaded ? '已上传' : '待上传' }}
        </Tag>
      </template>
      <template #action="{ row }">
        <ghost-button :disabled="!row.uploaded" @click.stop="openFile(row.id)">下载</ghost-button>
        <ghost-button @click.stop="handleDelete(row)">删除</ghost-button>
      </template>
    </BasicTable>
  </Page>
</template>
