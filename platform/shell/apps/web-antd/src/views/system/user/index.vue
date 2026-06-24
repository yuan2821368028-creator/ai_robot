<script setup lang="ts">
import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';
import type { User } from '#/api/admin';

import { ref } from 'vue';

import { Page, useVbenDrawer, useVbenModal } from '@vben/common-ui';

import {
  Dropdown,
  Menu,
  MenuItem,
  message,
  Popconfirm,
  Space,
  Tag,
} from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { deleteUser, getUsers } from '#/api/admin';

import { columns, querySchema, shortDept } from './data';
import DeptTree from './dept-tree.vue';
import UserAssignRoleModal from './user-assign-role-modal.vue';
import UserDrawer from './user-drawer.vue';

// 左侧部门树选中的部门 path（用于过滤用户）
const selectDept = ref<string[]>([]);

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
  pagerConfig: {},
  proxyConfig: {
    ajax: {
      query: async ({ page }, formValues: Record<string, any> = {}) => {
        return await getUsers({
          q: formValues.q,
          dept: selectDept.value[0],
          page: page.currentPage,
          pageSize: page.pageSize,
        });
      },
    },
  },
  rowConfig: { keyField: 'id' },
  id: 'system-user-index',
};

const [BasicTable, tableApi] = useVbenVxeGrid({ formOptions, gridOptions });

const [UserDrawerComp, drawerApi] = useVbenDrawer({
  connectedComponent: UserDrawer,
});

const [AssignRoleModal, roleModalApi] = useVbenModal({
  connectedComponent: UserAssignRoleModal,
});

function handleAdd() {
  drawerApi.setData({ dept: selectDept.value[0] });
  drawerApi.open();
}

function handleEdit(row: User) {
  drawerApi.setData({ record: row });
  drawerApi.open();
}

async function handleDelete(row: User) {
  await deleteUser(row.id);
  message.success('已删除');
  await tableApi.query();
}

function handleAssignRole(row: User) {
  roleModalApi.setData({ record: row });
  roleModalApi.open();
}
</script>

<template>
  <Page :auto-content-height="true">
    <PageActions :grid-api="tableApi">
      <a-button type="primary" @click="handleAdd">新增</a-button>
    </PageActions>
    <div class="flex h-full gap-2">
      <div class="w-[260px]">
        <DeptTree
          v-model:select-dept="selectDept"
          @select="() => tableApi.reload()"
        />
      </div>
      <BasicTable class="flex-1 overflow-hidden" table-title="用户列表">
        <template #dept="{ row }">
          {{ shortDept((row as User).primary_dept) }}
        </template>
        <template #status="{ row }">
          <Tag :color="(row as User).status === 'active' ? 'green' : 'default'">
            {{ (row as User).status === 'active' ? '已激活' : '禁用' }}
          </Tag>
        </template>
        <template #action="{ row }">
          <Space>
            <ghost-button @click="handleEdit(row as User)">编辑</ghost-button>
            <Popconfirm
              title="确认删除该用户？"
              placement="left"
              @confirm="handleDelete(row as User)"
            >
              <ghost-button danger @click.stop="">删除</ghost-button>
            </Popconfirm>
            <Dropdown placement="bottomRight">
              <template #overlay>
                <Menu>
                  <MenuItem
                    key="role"
                    :disabled="!(row as User).logto_id"
                    @click="handleAssignRole(row as User)"
                  >
                    分配角色
                  </MenuItem>
                </Menu>
              </template>
              <a-button size="small" type="link">更多</a-button>
            </Dropdown>
          </Space>
        </template>
      </BasicTable>
    </div>
    <UserDrawerComp @reload="tableApi.query()" />
    <AssignRoleModal @reload="tableApi.query()" />
  </Page>
</template>
