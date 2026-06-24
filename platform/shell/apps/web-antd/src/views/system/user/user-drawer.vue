<script setup lang="ts">
import type { Dept, User } from '#/api/admin';

import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { message } from 'ant-design-vue';

import { useVbenForm } from '#/adapter/form';
import { createUser, getDepartments, updateUser } from '#/api/admin';

const emit = defineEmits<{ reload: [] }>();

const isUpdate = ref(false);
const title = computed(() => (isUpdate.value ? '编辑用户' : '新增用户'));

function buildTreeSelectData(nodes: Dept[]): any[] {
  return nodes.map((n) => ({
    title: n.name,
    value: n.path,
    key: n.path,
    children: n.children ? buildTreeSelectData(n.children) : [],
  }));
}

const [BasicForm, formApi] = useVbenForm({
  commonConfig: {
    labelWidth: 90,
    componentProps: { class: 'w-full' },
  },
  schema: [
    {
      component: 'Input',
      fieldName: 'account',
      label: '账号',
      componentProps: { placeholder: '请输入账号' },
    },
    {
      component: 'Input',
      fieldName: 'name',
      label: '姓名',
      rules: 'required',
      componentProps: { placeholder: '请输入姓名' },
    },
    {
      component: 'Input',
      fieldName: 'email',
      label: '企业邮箱',
      componentProps: { placeholder: '请输入企业邮箱' },
    },
    {
      component: 'Input',
      fieldName: 'phone',
      label: '手机',
      componentProps: { placeholder: '请输入手机号' },
    },
    {
      component: 'RadioGroup',
      fieldName: 'gender',
      label: '性别',
      defaultValue: '男',
      componentProps: {
        options: [
          { label: '男', value: '男' },
          { label: '女', value: '女' },
        ],
      },
    },
    {
      component: 'Input',
      fieldName: 'primary_dept',
      label: '所属部门',
      componentProps: { placeholder: '请选择所属部门' },
    },
    {
      component: 'Select',
      fieldName: 'status',
      label: '状态',
      defaultValue: 'active',
      componentProps: {
        options: [
          { label: '已激活', value: 'active' },
          { label: '禁用', value: 'disabled' },
        ],
      },
    },
    {
      component: 'Textarea',
      fieldName: 'remark',
      label: '备注',
      componentProps: { rows: 3, placeholder: '请输入备注' },
    },
  ],
  showDefaultActions: false,
  wrapperClass: 'grid-cols-1',
});

async function initDeptTree() {
  const tree = await getDepartments();
  const treeData = buildTreeSelectData(tree);
  formApi.updateSchema([
    {
      fieldName: 'primary_dept',
      component: 'TreeSelect' as any,
      componentProps: {
        treeData,
        treeDefaultExpandAll: true,
        allowClear: true,
        placeholder: '请选择所属部门',
        showSearch: true,
        treeNodeFilterProp: 'title',
        class: 'w-full',
      },
    },
  ]);
}

const [BasicDrawer, drawerApi] = useVbenDrawer({
  onClosed: handleClosed,
  onConfirm: handleConfirm,
  async onOpenChange(isOpen) {
    if (!isOpen) return;
    const data = drawerApi.getData() as { dept?: string; record?: User };
    isUpdate.value = !!data?.record;
    await initDeptTree();
    if (isUpdate.value && data.record) {
      await formApi.setValues({ ...data.record });
    } else if (data?.dept) {
      await formApi.setFieldValue('primary_dept', data.dept);
    }
  },
});

async function handleConfirm() {
  try {
    drawerApi.lock(true);
    const { valid } = await formApi.validate();
    if (!valid) return;
    const values = await formApi.getValues();
    if (isUpdate.value) {
      const data = drawerApi.getData() as { record: User };
      await updateUser(data.record.id, values as Partial<User>);
    } else {
      await createUser(values as Partial<User>);
    }
    message.success('保存成功');
    emit('reload');
    drawerApi.close();
  } catch {
    // errors surfaced by message/validation
  } finally {
    drawerApi.lock(false);
  }
}

async function handleClosed() {
  await formApi.resetForm();
  isUpdate.value = false;
}
</script>

<template>
  <BasicDrawer :title="title" class="w-[520px]">
    <BasicForm />
  </BasicDrawer>
</template>
