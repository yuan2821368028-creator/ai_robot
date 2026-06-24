<script setup lang="ts">
import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { message } from 'ant-design-vue';

import { useVbenForm } from '#/adapter/form';
import { saveMcpServer } from '#/api/wecom-bot';

const emit = defineEmits<{ reload: [] }>();

const isUpdate = ref(false);
const title = computed(() => (isUpdate.value ? '编辑 MCP 服务器' : '新增 MCP 服务器'));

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
      componentProps: { placeholder: '唯一标识，如 tavily' },
    },
    {
      component: 'Input',
      fieldName: 'name',
      label: '名称',
      rules: 'required',
      componentProps: { placeholder: 'MCP 服务器名称' },
    },
    {
      component: 'Input',
      fieldName: 'url',
      label: 'URL',
      // stdio 用本地命令,url 可空;sse/http 为端点地址,必填
      dependencies: {
        triggerFields: ['transport'],
        required: (values) => values.transport !== 'stdio',
      },
      componentProps: { placeholder: 'sse/http 必填端点地址；stdio 可留空' },
    },
    {
      component: 'Select',
      fieldName: 'transport',
      label: '传输',
      defaultValue: 'sse',
      componentProps: {
        options: [
          { label: 'SSE', value: 'sse' },
          { label: 'HTTP', value: 'http' },
          { label: 'stdio', value: 'stdio' },
        ],
      },
    },
    {
      component: 'InputPassword',
      fieldName: 'auth',
      label: '认证',
      componentProps: { placeholder: '认证信息(可选;身份透传时填机器人 M2M 服务 token)' },
    },
    {
      component: 'Switch',
      fieldName: 'identityPassthrough',
      label: '身份透传',
      defaultValue: false,
      componentProps: { checkedChildren: '开', unCheckedChildren: '关' },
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
    // 标识为主键，编辑时锁定
    formApi.updateSchema([
      {
        fieldName: 'id',
        componentProps: { disabled: isUpdate.value, placeholder: '唯一标识，如 tavily' },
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
    await saveMcpServer({
      id: values.id,
      name: values.name,
      url: values.url,
      transport: values.transport,
      auth: values.auth,
      identityPassthrough: values.identityPassthrough,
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
