<script setup lang="ts">
import type { Dept } from '#/api/admin';

import { onMounted, ref } from 'vue';

import { RotateCw } from '@vben/icons';

import { Empty, InputSearch, Skeleton, Tree } from 'ant-design-vue';

import { getDepartments } from '#/api/admin';

defineOptions({ inheritAttrs: false });

const emit = defineEmits<{ select: [] }>();

const selectDept = defineModel<string[]>('selectDept', { required: true });

interface TreeNode {
  key: string;
  title: string;
  children?: TreeNode[];
}

const treeData = ref<TreeNode[]>([]);
const searchValue = ref('');
const loading = ref(true);

function mapTree(list: Dept[]): TreeNode[] {
  return list.map((d) => ({
    key: d.path,
    title: `${d.name} (${d.userCount ?? 0})`,
    children: d.children ? mapTree(d.children) : undefined,
  }));
}

async function loadTree() {
  loading.value = true;
  searchValue.value = '';
  selectDept.value = [];
  const tree = await getDepartments();
  treeData.value = mapTree(tree);
  loading.value = false;
}

function handleReload() {
  loadTree();
  emit('select');
}

onMounted(loadTree);
</script>

<template>
  <div :class="$attrs.class">
    <div class="bg-card rounded-lg border p-2">
      <Skeleton :loading="loading" :paragraph="{ rows: 8 }" active>
      <div class="bg-card flex h-full flex-col overflow-y-auto rounded-lg border">
        <div class="bg-card z-100 sticky left-0 top-0 p-2">
          <InputSearch
            v-model:value="searchValue"
            placeholder="搜索部门"
            size="small"
            allow-clear
          >
            <template #enterButton>
              <a-button @click="handleReload">
                <RotateCw class="text-primary size-4" />
              </a-button>
            </template>
          </InputSearch>
        </div>
        <div class="h-full overflow-x-hidden px-2 pb-2">
          <Tree
            v-if="treeData.length > 0"
            v-model:selected-keys="selectDept"
            :tree-data="treeData"
            :show-line="{ showLeafIcon: false }"
            :virtual="false"
            default-expand-all
            @select="$emit('select')"
          >
            <template #title="{ title }">
              <span v-if="searchValue && title.includes(searchValue)">
                {{ title.substring(0, title.indexOf(searchValue)) }}
                <span class="text-primary">{{ searchValue }}</span>
                {{ title.substring(title.indexOf(searchValue) + searchValue.length) }}
              </span>
              <span v-else>{{ title }}</span>
            </template>
          </Tree>
          <div v-else class="mt-5">
            <Empty :image="Empty.PRESENTED_IMAGE_SIMPLE" description="无部门数据" />
          </div>
        </div>
      </div>
      </Skeleton>
    </div>
  </div>
</template>
