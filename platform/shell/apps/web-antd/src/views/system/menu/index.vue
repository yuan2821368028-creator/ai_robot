<script setup lang="ts">
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Page } from '@vben/common-ui';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { getMenus } from '#/api/admin';

import { columns } from './data';

const gridOptions: VxeGridProps = {
  columns,
  height: 'auto',
  keepSource: true,
  pagerConfig: { enabled: false },
  proxyConfig: {
    ajax: {
      query: async () => {
        const arr = await getMenus();
        return { items: arr, total: arr.length };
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
  id: 'system-menu-index',
};

const [BasicTable] = useVbenVxeGrid({ gridOptions });
</script>

<template>
  <Page :auto-content-height="true">
    <BasicTable table-title="菜单列表">
      <template #toolbar-tools>
        <span class="text-muted-foreground text-sm">
          菜单单一来源 = 模块 manifest + 平台原生页，此处只读；可见性由角色权限控制
        </span>
      </template>
    </BasicTable>
  </Page>
</template>
