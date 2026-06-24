<script setup lang="ts">
import { ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { message } from 'ant-design-vue';

import { useVbenForm } from '#/adapter/form';
import { listFlows, startApproval } from '#/api/approval';

const emit = defineEmits<{ reload: [] }>();

const flowOptions = ref<{ label: string; value: string }[]>([]);

const [BasicForm, formApi] = useVbenForm({
  commonConfig: { labelWidth: 80, componentProps: { class: 'w-full' } },
  schema: [
    {
      component: 'Select',
      fieldName: 'flowKey',
      label: '审批流程',
      rules: 'required',
      componentProps: { placeholder: '选择审批流程', options: [] },
    },
    {
      component: 'Input',
      fieldName: 'title',
      label: '标题',
      rules: 'required',
      componentProps: { placeholder: '如 采购单 PO-2026-002 付款审批' },
    },
    {
      component: 'InputNumber',
      fieldName: 'amount',
      label: '金额',
      componentProps: { placeholder: '涉及金额，用于分级审批', min: 0, class: 'w-full' },
    },
    {
      component: 'Textarea',
      fieldName: 'remark',
      label: '说明',
      componentProps: { placeholder: '审批事由 / 补充说明', rows: 4 },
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
    const flows = await listFlows();
    flowOptions.value = (flows ?? [])
      .filter((f) => f.enabled !== false)
      .map((f) => ({ label: f.name, value: f.key }));
    await formApi.updateSchema([
      { fieldName: 'flowKey', componentProps: { options: flowOptions.value } },
    ]);
  },
});

async function handleConfirm() {
  try {
    drawerApi.lock(true);
    const { valid } = await formApi.validate();
    if (!valid) return;
    const v = await formApi.getValues();
    await startApproval({
      flowKey: v.flowKey,
      title: v.title,
      payload: { amount: v.amount ?? null, remark: v.remark ?? null },
    });
    message.success('已发起审批');
    emit('reload');
    drawerApi.close();
  } catch {
    // 校验/请求错误已由全局提示
  } finally {
    drawerApi.lock(false);
  }
}

async function handleClosed() {
  await formApi.resetForm();
}
</script>

<template>
  <BasicDrawer title="发起审批" class="w-[480px]">
    <BasicForm />
  </BasicDrawer>
</template>
