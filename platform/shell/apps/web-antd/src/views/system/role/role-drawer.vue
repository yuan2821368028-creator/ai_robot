<script setup lang="ts">
import { computed, reactive, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import {
  Checkbox,
  Form,
  Input,
  message,
  Select,
  Tree,
} from 'ant-design-vue';

import {
  createRole,
  getDepartments,
  getPermissionTree,
  getRoleDepts,
  getRolePermissions,
  updateRole,
  type Dept,
  type PermNode,
  type Role,
} from '#/api/admin';

import { SCOPES } from './data';

const emit = defineEmits<{ reload: [] }>();

const FormItem = Form.Item;
const SelectOption = Select.Option;

const editing = ref<null | Role>(null);
const readonly = computed(() => !!editing.value?.builtin);
const title = computed(() =>
  editing.value
    ? editing.value.builtin
      ? '查看角色'
      : '编辑角色'
    : '新增角色',
);

const form = reactive<any>({});
const permTree = ref<PermNode[]>([]);
const deptTree = ref<any[]>([]);
const allPermKeys = ref<Set<string>>(new Set());
const checkedPerms = ref<string[]>([]);
const permStrictly = ref(false); // false=节点关联(父子联动), true=节点独立
const deptChecked = ref<string[]>([]);

function collectPerms(nodes: PermNode[], set: Set<string>) {
  for (const n of nodes) {
    if (n.perm) set.add(n.perm);
    if (n.children) collectPerms(n.children, set);
  }
}
function mapDept(list: Dept[]): any[] {
  return list.map((d) => ({
    key: d.path,
    title: d.name,
    children: d.children ? mapDept(d.children) : undefined,
  }));
}

async function ensureTrees() {
  if (permTree.value.length === 0) {
    permTree.value = await getPermissionTree();
    allPermKeys.value = new Set();
    collectPerms(permTree.value, allPermKeys.value);
  }
  if (deptTree.value.length === 0) {
    deptTree.value = mapDept(await getDepartments());
  }
}

const [BasicDrawer, drawerApi] = useVbenDrawer({
  onClosed: handleClosed,
  onConfirm: handleConfirm,
  async onOpenChange(isOpen) {
    if (!isOpen) return;
    await ensureTrees();
    const data = drawerApi.getData() as { record?: Role };
    editing.value = data?.record ?? null;
    if (editing.value) {
      Object.assign(form, { ...editing.value });
      const [perms, depts] = await Promise.all([
        getRolePermissions(editing.value.id),
        getRoleDepts(editing.value.id),
      ]);
      // 只回显按钮级 perm（树会自动联动父节点）
      checkedPerms.value = perms.filter((p) => allPermKeys.value.has(p));
      deptChecked.value = depts;
    } else {
      Object.assign(form, {
        name: '',
        key: '',
        dataScope: 'self',
        status: 'active',
        remark: '',
      });
      checkedPerms.value = [];
      deptChecked.value = [];
    }
  },
});

async function handleConfirm() {
  if (readonly.value) {
    drawerApi.close();
    return;
  }
  if (!form.name || (!editing.value && !form.key)) {
    message.warning('请填写角色名称与标识');
    return;
  }
  try {
    drawerApi.lock(true);
    // 收集勾选中的"按钮"perm（过滤掉目录/菜单父节点 key）
    const raw = Array.isArray(checkedPerms.value)
      ? checkedPerms.value
      : ((checkedPerms.value as any).checked ?? []);
    const permissions = raw.filter((k: string) => allPermKeys.value.has(k));
    const payload = {
      ...form,
      permissions,
      deptPaths: form.dataScope === 'custom' ? deptChecked.value : [],
    };
    if (editing.value) await updateRole(editing.value.id, payload);
    else await createRole(payload);
    message.success('保存成功');
    emit('reload');
    drawerApi.close();
  } finally {
    drawerApi.lock(false);
  }
}

function handleClosed() {
  editing.value = null;
  permStrictly.value = false;
  checkedPerms.value = [];
  deptChecked.value = [];
}
</script>

<template>
  <BasicDrawer :title="title" class="w-[800px]">
    <Form :label-col="{ span: 4 }" class="mt-1">
      <div class="flex gap-3">
        <FormItem label="名称" required class="flex-1">
          <Input v-model:value="form.name" :disabled="readonly" />
        </FormItem>
        <FormItem label="标识" required class="flex-1">
          <Input
            v-model:value="form.key"
            :disabled="!!editing"
            placeholder="如 doctor"
          />
        </FormItem>
      </div>
      <FormItem label="数据范围">
        <Select
          v-model:value="form.dataScope"
          :disabled="readonly"
          style="width: 260px"
        >
          <SelectOption v-for="s in SCOPES" :key="s.value" :value="s.value">
            {{ s.label }}
          </SelectOption>
        </Select>
      </FormItem>
      <FormItem v-if="form.dataScope === 'custom'" label="科室权限">
        <div class="max-h-48 overflow-auto rounded border p-2">
          <Tree
            v-model:checked-keys="deptChecked"
            :tree-data="deptTree"
            checkable
            :disabled="readonly"
            :default-expand-all="true"
          />
        </div>
      </FormItem>
      <FormItem label="菜单权限">
        <div class="mb-2">
          <Checkbox v-model:checked="permStrictly" :disabled="readonly">
            节点独立（不父子联动）
          </Checkbox>
        </div>
        <div class="max-h-72 overflow-auto rounded border p-2">
          <Tree
            v-model:checked-keys="checkedPerms"
            :tree-data="permTree"
            :field-names="{ title: 'title', key: 'key', children: 'children' }"
            checkable
            :disabled="readonly"
            :check-strictly="permStrictly"
            :default-expand-all="false"
          />
        </div>
      </FormItem>
      <FormItem label="状态">
        <Select v-model:value="form.status" :disabled="readonly" style="width: 120px">
          <SelectOption value="active">已启用</SelectOption>
          <SelectOption value="disabled">已禁用</SelectOption>
        </Select>
      </FormItem>
      <FormItem label="备注">
        <Input.TextArea v-model:value="form.remark" :disabled="readonly" :rows="2" />
      </FormItem>
    </Form>
  </BasicDrawer>
</template>
