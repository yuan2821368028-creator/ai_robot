<script setup lang="ts">
import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { message } from 'ant-design-vue';

import { useVbenForm } from '#/adapter/form';
import {
  createPosition,
  updatePosition,
  type Position,
} from '#/api/admin';

const emit = defineEmits<{ reload: [] }>();

const isUpdate = ref(false);
const title = computed(() => (isUpdate.value ? '编辑岗位' : '新增岗位'));

const [BasicForm, formApi] = useVbenForm({
  commonConfig: {
    labelWidth: 80,
    componentProps: { class: 'w-full' },
  },
  schema: [
    {
      component: 'Input',
      fieldName: 'code',
      label: '岗位编码',
      rules: 'required',
      componentProps: { placeholder: '请输入岗位编码' },
    },
    {
      component: 'Input',
      fieldName: 'name',
      label: '岗位名称',
      rules: 'required',
      componentProps: { placeholder: '请输入岗位名称' },
    },
    {
      component: 'InputNumber',
      fieldName: 'sort',
      label: '显示顺序',
      defaultValue: 0,
      componentProps: { min: 0, style: 'width:100%' },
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

const [BasicDrawer, drawerApi] = useVbenDrawer({
  onClosed: handleClosed,
  onConfirm: handleConfirm,
  async onOpenChange(isOpen) {
    if (!isOpen) return;
    const data = drawerApi.getData() as { record?: Position };
    isUpdate.value = !!data?.record;
    if (isUpdate.value && data.record) {
      await formApi.setValues({ ...data.record });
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
      const data = drawerApi.getData() as { record: Position };
      await updatePosition(data.record.id, values as Partial<Position>);
    } else {
      await createPosition(values as Partial<Position>);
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
