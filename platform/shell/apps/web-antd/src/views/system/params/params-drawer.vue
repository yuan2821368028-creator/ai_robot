<script setup lang="ts">
import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { message } from 'ant-design-vue';

import { useVbenForm } from '#/adapter/form';
import { setConfig } from '#/api/admin';

import { formatConfigValue, isBooleanConfigKey, parseConfigValue } from './config';

const emit = defineEmits<{ reload: [] }>();

const isUpdate = ref(false);
const title = computed(() => (isUpdate.value ? '编辑参数' : '新增参数'));

const [BasicForm, formApi] = useVbenForm({
  commonConfig: {
    labelWidth: 80,
    componentProps: { class: 'w-full' },
  },
  schema: [
    {
      component: 'Input',
      fieldName: 'key',
      label: '参数键',
      rules: 'required',
      componentProps: { placeholder: '如 platform.title' },
    },
    {
      component: 'Textarea',
      fieldName: 'value',
      label: '参数值',
      componentProps: {
        rows: 4,
        placeholder: '字符串或 JSON，如 "天工平台" 或 {"x":1}',
      },
    },
    {
      component: 'Input',
      fieldName: 'description',
      label: '描述',
      componentProps: { placeholder: '可选说明' },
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
    const data = drawerApi.getData() as { record?: { key: string; value: unknown } };
    isUpdate.value = !!data?.record;
    if (isUpdate.value && data.record) {
      setValueField(data.record.key);
      await formApi.setValues({
        key: data.record.key,
        value: formatConfigValue(data.record.key, data.record.value),
        description: '',
      });
      // disable key field in edit mode
      formApi.updateSchema([
        { fieldName: 'key', componentProps: { disabled: true } },
      ]);
    } else {
      setValueField('');
      formApi.updateSchema([
        { fieldName: 'key', componentProps: { disabled: false } },
      ]);
    }
  },
});

function setValueField(key: string) {
  const booleanConfig = isBooleanConfigKey(key);
  formApi.updateSchema([
    {
      fieldName: 'value',
      component: booleanConfig ? 'Switch' : 'Textarea',
      componentProps: booleanConfig
        ? { checkedChildren: '显示', unCheckedChildren: '隐藏' }
        : {
            rows: 4,
            placeholder: '字符串或 JSON，如 "天工平台" 或 {"x":1}',
          },
      label: booleanConfig ? '是否显示' : '参数值',
    },
  ]);
}

async function handleConfirm() {
  try {
    drawerApi.lock(true);
    const { valid } = await formApi.validate();
    if (!valid) return;
    const values = await formApi.getValues();
    const parsedValue = parseConfigValue(values.key as string, values.value);
    await setConfig(
      values.key as string,
      parsedValue,
      (values.description as string) || undefined,
    );
    message.success('已保存');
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
