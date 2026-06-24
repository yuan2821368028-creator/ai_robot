<script setup lang="ts">
import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { message } from 'ant-design-vue';

import { useVbenForm } from '#/adapter/form';
import {
  createDepartment,
  getDepartments,
  updateDepartment,
  type Dept,
} from '#/api/admin';

const emit = defineEmits<{ reload: [] }>();

const isUpdate = ref(false);
const title = computed(() => (isUpdate.value ? '编辑部门' : '新增部门'));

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
    labelWidth: 80,
    componentProps: { class: 'w-full' },
  },
  schema: [
    {
      component: 'Input',
      fieldName: 'pid',
      label: '上级部门',
      // 用自定义渲染替代，实际由 updateSchema 注入 TreeSelect
      componentProps: { placeholder: '不选则为顶级部门' },
    },
    {
      component: 'Input',
      fieldName: 'name',
      label: '部门名称',
      rules: 'required',
      componentProps: { placeholder: '请输入部门名称' },
    },
    {
      component: 'Select',
      fieldName: 'status',
      label: '状态',
      defaultValue: 'active',
      componentProps: {
        options: [
          { label: '启用', value: 'active' },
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
      fieldName: 'pid',
      component: 'TreeSelect' as any,
      componentProps: {
        treeData,
        treeDefaultExpandAll: true,
        allowClear: true,
        placeholder: '不选则为顶级部门',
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
    const data = drawerApi.getData() as { record?: Dept; pid?: string };
    isUpdate.value = !!data?.record;
    await initDeptTree();
    if (isUpdate.value && data.record) {
      await formApi.setValues({
        name: data.record.name,
        pid: data.record.pid ?? undefined,
        status: data.record.status,
        remark: data.record.remark,
      });
    } else if (data?.pid) {
      await formApi.setFieldValue('pid', data.pid);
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
      const data = drawerApi.getData() as { record: Dept };
      await updateDepartment({
        path: data.record.path,
        name: values.name,
        status: values.status,
        remark: values.remark,
      });
    } else {
      await createDepartment({
        name: values.name,
        pid: values.pid || undefined,
        status: values.status,
        remark: values.remark,
      });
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
  <BasicDrawer :title="title" class="w-[480px]">
    <BasicForm />
  </BasicDrawer>
</template>
