<script setup lang="ts">
import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { message } from 'ant-design-vue';

import { useVbenForm } from '#/adapter/form';
import { listGroups, saveTask } from '#/api/wecom-bot';

const emit = defineEmits<{ reload: [] }>();

const isUpdate = ref(false);
const editingId = ref<string>();
const title = computed(() => (isUpdate.value ? '编辑任务' : '新增任务'));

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
      label: '任务 ID',
      rules: 'required',
      componentProps: { placeholder: '唯一标识，如 daily-9am' },
    },
    {
      component: 'Select',
      fieldName: 'type',
      label: '类型',
      defaultValue: 'daily_summary',
      componentProps: {
        options: [
          { label: '每日汇总', value: 'daily_summary' },
          { label: 'MCP 查询', value: 'mcp_query' },
          { label: '广播', value: 'broadcast' },
        ],
      },
    },
    {
      component: 'Select',
      fieldName: 'groupId',
      label: '目标群',
      // 每日汇总 / MCP 查询按群驱动,必选;广播可留空
      dependencies: {
        triggerFields: ['type'],
        required: (values) => values.type !== 'broadcast',
      },
      componentProps: {
        allowClear: true,
        placeholder: '选择执行任务的群（广播可留空）',
        options: [] as { label: string; value: string }[],
      },
    },
    {
      component: 'Input',
      fieldName: 'cron',
      label: 'Cron',
      rules: 'required',
      componentProps: { placeholder: '如 0 9 * * *（每天 9:00）' },
    },
    {
      component: 'Textarea',
      fieldName: 'query',
      label: '查询语句',
      dependencies: {
        triggerFields: ['type'],
        show: (values) => values.type === 'mcp_query',
      },
      componentProps: { rows: 3, placeholder: '发给 MCP 的查询内容' },
    },
    {
      component: 'Textarea',
      fieldName: 'text',
      label: '广播文本',
      dependencies: {
        triggerFields: ['type'],
        show: (values) => values.type === 'broadcast',
      },
      componentProps: { rows: 3, placeholder: '要广播的消息内容' },
    },
    {
      component: 'Select',
      fieldName: 'groups',
      label: '广播群',
      dependencies: {
        triggerFields: ['type'],
        show: (values) => values.type === 'broadcast',
      },
      componentProps: {
        mode: 'multiple',
        allowClear: true,
        placeholder: '选择广播目标群（留空=目标群）',
        options: [] as { label: string; value: string }[],
      },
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
    editingId.value = undefined;
  },
  onConfirm: handleConfirm,
  async onOpenChange(isOpen) {
    if (!isOpen) return;
    try {
      const groups = await listGroups();
      const groupOptions = groups.map((g) => ({ label: g.name, value: g.id }));
      formApi.updateSchema([
        {
          fieldName: 'groupId',
          componentProps: {
            allowClear: true,
            placeholder: '选择执行任务的群（广播可留空）',
            options: groupOptions,
          },
        },
        {
          fieldName: 'groups',
          componentProps: {
            mode: 'multiple',
            allowClear: true,
            placeholder: '选择广播目标群（留空=目标群）',
            options: groupOptions,
          },
        },
      ]);
    } catch {
      // 群列表拉取失败不阻塞表单
    }
    const { record } = (drawerApi.getData() as { record?: any }) ?? {};
    isUpdate.value = !!record;
    editingId.value = record?.id;
    if (record) {
      const payload = (record.payload ?? {}) as Record<string, unknown>;
      // 把 payload 子字段摊平回表单
      await formApi.setValues({
        id: record.id,
        type: record.type,
        groupId: record.groupId,
        cron: record.cron,
        enabled: record.enabled,
        query: payload.query,
        text: payload.text,
        groups: payload.groups,
      });
    }
  },
});

async function handleConfirm() {
  drawerApi.lock(true);
  try {
    const { valid } = await formApi.validate();
    if (!valid) return;
    const values = (await formApi.getValues()) as Record<string, any>;
    const { query, text, groups, ...rest } = values;
    // 始终按 type 构造 payload 并下发,避免切换类型后旧 payload 残留(后端 coalesce 缺省保留旧值)
    let payload: Record<string, unknown> = {};
    if (rest.type === 'mcp_query') payload = { query };
    else if (rest.type === 'broadcast') payload = { text, groups };
    const body: Record<string, unknown> = {
      id: editingId.value ?? rest.id,
      groupId: rest.groupId || undefined,
      type: rest.type,
      cron: rest.cron,
      enabled: rest.enabled,
      payload,
    };
    await saveTask(body);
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
