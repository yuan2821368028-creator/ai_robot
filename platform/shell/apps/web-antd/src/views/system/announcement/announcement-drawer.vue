<script setup lang="ts">
import { ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { message } from 'ant-design-vue';

import { useVbenForm } from '#/adapter/form';
import {
  createAnnouncement,
  updateAnnouncement,
} from '#/api/admin';

const emit = defineEmits<{ reload: [] }>();

const isUpdate = ref(false);
const recordId = ref<string | undefined>(undefined);

const [BasicForm, formApi] = useVbenForm({
  commonConfig: { labelWidth: 70 },
  layout: 'vertical',
  schema: [
    {
      component: 'Input',
      fieldName: 'title',
      label: '标题',
      rules: 'required',
      componentProps: { placeholder: '请输入公告标题' },
    },
    {
      component: 'Select',
      fieldName: 'level',
      label: '级别',
      defaultValue: 'info',
      rules: 'required',
      componentProps: {
        options: [
          { label: '通知', value: 'info' },
          { label: '提醒', value: 'warning' },
          { label: '重要', value: 'important' },
        ],
      },
    },
    {
      component: 'Select',
      fieldName: 'status',
      label: '状态',
      defaultValue: 'published',
      rules: 'required',
      componentProps: {
        options: [
          { label: '已发布', value: 'published' },
          { label: '草稿', value: 'draft' },
        ],
      },
    },
    {
      component: 'Textarea',
      fieldName: 'content',
      label: '内容',
      rules: 'required',
      componentProps: { rows: 5, placeholder: '请输入公告内容' },
    },
  ],
  showDefaultActions: false,
});

const [BasicDrawer, drawerApi] = useVbenDrawer({
  onOpenChange: handleOpenChange,
  onConfirm: handleConfirm,
  onClosed: handleClosed,
});

function handleOpenChange(open: boolean) {
  if (!open) return;
  const data = drawerApi.getData<{ record?: any }>();
  const record = data?.record;
  isUpdate.value = !!record;
  recordId.value = record?.id;
  if (record) {
    formApi.setValues({
      title: record.title,
      level: record.level,
      status: record.status,
      content: record.content,
    });
  } else {
    formApi.resetForm();
  }
}

async function handleConfirm() {
  const { valid } = await formApi.validate();
  if (!valid) return;
  const values = await formApi.getValues();
  try {
    drawerApi.lock(true);
    if (isUpdate.value && recordId.value) {
      await updateAnnouncement(recordId.value, { ...values });
    } else {
      await createAnnouncement({ ...values });
    }
    message.success('已保存');
    emit('reload');
    drawerApi.close();
  } finally {
    drawerApi.lock(false);
  }
}

function handleClosed() {
  formApi.resetForm();
  isUpdate.value = false;
  recordId.value = undefined;
}
</script>

<template>
  <BasicDrawer
    :title="isUpdate ? '编辑公告' : '新增公告'"
    class="w-[520px]"
  >
    <BasicForm />
  </BasicDrawer>
</template>
