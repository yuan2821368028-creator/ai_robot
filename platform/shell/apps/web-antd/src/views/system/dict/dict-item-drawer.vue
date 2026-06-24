<script setup lang="ts">
import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { message } from 'ant-design-vue';

import { useVbenForm } from '#/adapter/form';
import { createDictItem, updateDictItem } from '#/api/admin';

const emit = defineEmits<{ reload: [] }>();

const isUpdate = ref(false);
const title = computed(() => (isUpdate.value ? '编辑字典项' : '新增字典项'));

const [BasicForm, formApi] = useVbenForm({
  commonConfig: {
    labelWidth: 80,
    componentProps: { class: 'w-full' },
  },
  schema: [
    {
      component: 'Input',
      fieldName: 'label',
      label: '标签',
      rules: 'required',
      componentProps: { placeholder: '如 男' },
    },
    {
      component: 'Input',
      fieldName: 'value',
      label: '值',
      rules: 'required',
      componentProps: { placeholder: '如 male / 1' },
    },
    {
      component: 'InputNumber',
      fieldName: 'sort',
      label: '排序',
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
  ],
  showDefaultActions: false,
  wrapperClass: 'grid-cols-1',
});

const [BasicDrawer, drawerApi] = useVbenDrawer({
  onClosed: handleClosed,
  onConfirm: handleConfirm,
  async onOpenChange(isOpen) {
    if (!isOpen) return;
    const data = drawerApi.getData() as { record?: any; typeCode?: string };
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
      const data = drawerApi.getData() as { record: any };
      await updateDictItem(data.record.id, values);
    } else {
      const data = drawerApi.getData() as { typeCode: string };
      await createDictItem({ ...values, typeCode: data.typeCode });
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
