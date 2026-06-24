<script setup lang="ts">
import type { VxeGridProps } from '#/adapter/vxe-table';

import { ref } from 'vue';

import { Page, useVbenDrawer } from '@vben/common-ui';

import { message, Popconfirm } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  deleteDictItem,
  deleteDictType,
  getDictItems,
  getDictTypes,
} from '#/api/admin';

import DictItemDrawer from './dict-item-drawer.vue';
import DictTypeDrawer from './dict-type-drawer.vue';

// 当前选中的字典类型
const currentType = ref<any>(null);

// ---- 字典类型表格 ----
const typeGridOptions: VxeGridProps = {
  columns: [
    { field: 'name', title: '字典名称', minWidth: 120 },
    { field: 'code', title: '编码', minWidth: 120 },
    {
      title: '操作',
      fixed: 'right',
      width: 110,
      resizable: false,
      slots: { default: 'type-action' },
    },
  ],
  height: 'auto',
  keepSource: true,
  pagerConfig: { enabled: false },
  rowConfig: { keyField: 'id', isCurrent: true },
  proxyConfig: {
    ajax: {
      query: async () => {
        const arr = await getDictTypes();
        return { items: arr, total: arr.length };
      },
    },
  },
  id: 'system-dict-type',
};

const [TypeTable, typeApi] = useVbenVxeGrid({
  gridOptions: typeGridOptions,
  gridEvents: { cellClick: handleTypeRowClick },
});

// ---- 字典项表格 ----
const itemGridOptions: VxeGridProps = {
  columns: [
    { field: 'label', title: '标签', minWidth: 120 },
    { field: 'value', title: '值', minWidth: 120 },
    { field: 'sort', title: '排序', width: 80 },
    {
      title: '操作',
      fixed: 'right',
      width: 110,
      resizable: false,
      slots: { default: 'item-action' },
    },
  ],
  height: 'auto',
  keepSource: true,
  pagerConfig: { enabled: false },
  rowConfig: { keyField: 'id' },
  proxyConfig: {
    ajax: {
      query: async () => {
        if (!currentType.value?.code) return { items: [], total: 0 };
        const arr = await getDictItems(currentType.value.code);
        return { items: arr, total: arr.length };
      },
    },
  },
  id: 'system-dict-item',
};

const [ItemTable, itemApi] = useVbenVxeGrid({ gridOptions: itemGridOptions });

// 点击类型行 → 切换并拉取字典项
function handleTypeRowClick({ row }: { row: any }) {
  currentType.value = row;
  itemApi.query();
}

// ---- 字典类型抽屉 ----
const [DictTypeDrawerComp, typeDrawerApi] = useVbenDrawer({
  connectedComponent: DictTypeDrawer,
});

function handleAddType() {
  typeDrawerApi.setData({});
  typeDrawerApi.open();
}

function handleEditType(row: any) {
  typeDrawerApi.setData({ record: row });
  typeDrawerApi.open();
}

async function handleDeleteType(row: any) {
  await deleteDictType(row.id);
  message.success('已删除');
  if (currentType.value?.id === row.id) {
    currentType.value = null;
    itemApi.query();
  }
  await typeApi.query();
}

// ---- 字典项抽屉 ----
const [DictItemDrawerComp, itemDrawerApi] = useVbenDrawer({
  connectedComponent: DictItemDrawer,
});

function handleAddItem() {
  if (!currentType.value) {
    message.warning('请先选择字典类型');
    return;
  }
  itemDrawerApi.setData({ typeCode: currentType.value.code });
  itemDrawerApi.open();
}

function handleEditItem(row: any) {
  itemDrawerApi.setData({ record: row, typeCode: currentType.value?.code });
  itemDrawerApi.open();
}

async function handleDeleteItem(row: any) {
  await deleteDictItem(row.id);
  message.success('已删除');
  await itemApi.query();
}
</script>

<template>
  <Page :auto-content-height="true">
    <div class="flex h-full gap-2">
      <!-- 左侧：字典类型 -->
      <div class="h-full w-[380px]">
        <TypeTable table-title="字典类型">
          <template #toolbar-tools>
            <a-button type="primary" @click="handleAddType">新增</a-button>
          </template>
          <template #type-action="{ row }">
            <ghost-button @click.stop="handleEditType(row)">编辑</ghost-button>
            <Popconfirm title="删除类型及其条目？" placement="left" @confirm="handleDeleteType(row)">
              <ghost-button danger @click.stop="">删除</ghost-button>
            </Popconfirm>
          </template>
        </TypeTable>
      </div>

      <!-- 右侧：字典项 -->
      <div class="h-full flex-1 overflow-hidden">
        <ItemTable :table-title="currentType ? `${currentType.name} — 字典项` : '字典项'">
          <template #toolbar-tools>
            <a-button type="primary" :disabled="!currentType" @click="handleAddItem">新增</a-button>
          </template>
          <template #item-action="{ row }">
            <ghost-button @click.stop="handleEditItem(row)">编辑</ghost-button>
            <Popconfirm title="确认删除该字典项？" placement="left" @confirm="handleDeleteItem(row)">
              <ghost-button danger @click.stop="">删除</ghost-button>
            </Popconfirm>
          </template>
        </ItemTable>
      </div>
    </div>

    <DictTypeDrawerComp @reload="typeApi.query()" />
    <DictItemDrawerComp @reload="itemApi.query()" />
  </Page>
</template>
