<script setup lang="ts">
import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { message } from 'ant-design-vue';

import { useVbenForm } from '#/adapter/form';
import { saveAibot } from '#/api/wecom-bot';

const emit = defineEmits<{ reload: [] }>();

const isUpdate = ref(false);
const title = computed(() =>
  isUpdate.value ? '编辑智能机器人' : '新增智能机器人',
);

const [BasicForm, formApi] = useVbenForm({
  commonConfig: {
    labelWidth: 96,
    componentProps: { class: 'w-full' },
  },
  showDefaultActions: false,
  wrapperClass: 'grid-cols-1',
  schema: [
    {
      component: 'Input',
      fieldName: 'id',
      label: '标识',
      rules: 'required',
      componentProps: { placeholder: '自定义标识,如 tiangong / kefu-bot' },
    },
    {
      component: 'Input',
      fieldName: 'name',
      label: '名称',
      componentProps: { placeholder: '显示名称(可选)' },
    },
    {
      component: 'Input',
      fieldName: 'botId',
      label: 'BotID',
      rules: 'required',
      componentProps: { placeholder: '企微智能机器人 BotID' },
    },
    {
      component: 'InputPassword',
      fieldName: 'secret',
      label: 'Secret',
      componentProps: { placeholder: '留空或保留 ******** 不修改' },
    },
    {
      component: 'Input',
      fieldName: 'wsUrl',
      label: '长连接地址',
      defaultValue: 'wss://openws.work.weixin.qq.com',
      componentProps: { placeholder: 'wss://openws.work.weixin.qq.com' },
    },
    {
      component: 'Switch',
      fieldName: 'enabled',
      label: '启用',
      defaultValue: true,
    },
  ],
});

const [BasicDrawer, drawerApi] = useVbenDrawer({
  onClosed: () => {
    formApi.resetForm();
    isUpdate.value = false;
  },
  onConfirm: handleConfirm,
  async onOpenChange(isOpen) {
    if (!isOpen) return;
    const { record } = (drawerApi.getData() as { record?: any }) ?? {};
    isUpdate.value = !!record;
    // 标识为主键,编辑时锁定
    formApi.updateSchema([
      {
        fieldName: 'id',
        componentProps: {
          disabled: isUpdate.value,
          placeholder: '自定义标识,如 tiangong / kefu-bot',
        },
      },
    ]);
    if (record) await formApi.setValues(record);
  },
});

async function handleConfirm() {
  drawerApi.lock(true);
  try {
    const { valid } = await formApi.validate();
    if (!valid) return;
    const values = (await formApi.getValues()) as Record<string, any>;
    await saveAibot({
      id: values.id,
      name: values.name,
      botId: values.botId,
      secret: values.secret,
      wsUrl: values.wsUrl,
      enabled: values.enabled,
    });
    message.success('已保存');
    emit('reload');
    drawerApi.close();
  } finally {
    drawerApi.lock(false);
  }
}
</script>

<template>
  <BasicDrawer :title="title" class="w-[480px]">
    <BasicForm />
  </BasicDrawer>
</template>
