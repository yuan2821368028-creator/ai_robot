<script setup lang="ts">
import { computed, ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import { message } from 'ant-design-vue';

import { useVbenForm } from '#/adapter/form';
import {
  getGroupMcp,
  listMcpServers,
  saveGroup,
  setGroupMcp,
} from '#/api/wecom-bot';

const emit = defineEmits<{ reload: [] }>();

const isUpdate = ref(false);
const title = computed(() => (isUpdate.value ? '编辑群' : '新增群'));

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
      label: '群 ID',
      rules: 'required',
      componentProps: {
        placeholder: '群会话 ID（解密=conversation_id，R: 开头；智能机器人=官方 chatid）',
      },
    },
    {
      component: 'Input',
      fieldName: 'name',
      label: '群名称',
      rules: 'required',
      componentProps: { placeholder: '企微群名称' },
    },
    {
      component: 'Textarea',
      fieldName: 'persona',
      label: '人设',
      componentProps: { rows: 4, placeholder: '机器人在该群的角色设定 / system prompt' },
    },
    {
      component: 'Input',
      fieldName: 'kbCollection',
      label: '知识库',
      componentProps: { placeholder: '知识库 collection 名（可选）' },
    },
    {
      component: 'Input',
      fieldName: 'webhook',
      label: 'Webhook',
      componentProps: { placeholder: '企微机器人 webhook URL（可选）' },
    },
    {
      component: 'Input',
      fieldName: 'chatid',
      label: '智能机器人 chatid',
      componentProps: {
        placeholder: '多群时填:智能机器人长连接的群标识（@日志里的 chatid，wr 开头）',
      },
    },
    {
      component: 'Select',
      fieldName: 'replyMode',
      label: '回复模式',
      defaultValue: 'command_only',
      componentProps: {
        options: [
          { label: '命令', value: 'command_only' },
          { label: '仅@', value: 'mention_only' },
          { label: '静默', value: 'silent' },
        ],
      },
    },
    {
      component: 'Switch',
      fieldName: 'followupEnabled',
      label: '群内非 @ 响应',
      defaultValue: false,
      componentProps: { checkedChildren: '开', unCheckedChildren: '关' },
      help: '开启后:①叫机器人名字（如"小助手"）即触发,无需 @;②机器人回复后窗口内,同一人非 @ 追问也自动接。均按说话人手机号认到本人、按其 ERP 权限查',
    },
    {
      component: 'InputNumber',
      fieldName: 'followupWindowMin',
      label: '追问窗口',
      defaultValue: 2,
      componentProps: { min: 1, max: 30, addonAfter: '分钟', class: 'w-full' },
    },
    {
      component: 'Select',
      fieldName: 'mcpServers',
      label: 'MCP 授权',
      componentProps: {
        mode: 'multiple',
        placeholder: '选择该群可用的 MCP 服务器',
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
  },
  onConfirm: handleConfirm,
  async onOpenChange(isOpen) {
    if (!isOpen) return;
    const { record } = (drawerApi.getData() as { record?: any }) ?? {};
    isUpdate.value = !!record;
    // 拉取 MCP 服务器列表填充多选项;群 ID 编辑时锁定(主键不可改)
    try {
      const servers = await listMcpServers();
      formApi.updateSchema([
        {
          fieldName: 'mcpServers',
          componentProps: {
            mode: 'multiple',
            placeholder: '选择该群可用的 MCP 服务器',
            options: servers.map((s) => ({ label: s.name, value: s.id })),
          },
        },
      ]);
    } catch {
      // MCP 列表拉取失败不阻塞表单
    }
    formApi.updateSchema([
      {
        fieldName: 'id',
        componentProps: {
          disabled: isUpdate.value,
          placeholder:
            '群会话 ID（解密=conversation_id，R: 开头；智能机器人=官方 chatid）',
        },
      },
    ]);
    if (record) {
      await formApi.setValues(record);
      // 每群 MCP 授权是独立端点，record 上没有，需单独拉取
      try {
        const mcpServers = await getGroupMcp(record.id);
        await formApi.setValues({ mcpServers });
      } catch {
        // 授权拉取失败不阻塞表单
      }
    }
  },
});

async function handleConfirm() {
  drawerApi.lock(true);
  try {
    const { valid } = await formApi.validate();
    if (!valid) return;
    const values = (await formApi.getValues()) as Record<string, any>;
    const mcpServers: string[] = values.mcpServers ?? [];
    await saveGroup({
      id: values.id,
      name: values.name,
      persona: values.persona,
      kbCollection: values.kbCollection,
      webhook: values.webhook,
      replyMode: values.replyMode,
      enabled: values.enabled,
      chatid: values.chatid,
      followupEnabled: values.followupEnabled,
      followupWindowMin: values.followupWindowMin,
    });
    // 每群 MCP 授权走独立端点 PUT /api/wb/groups/:id/mcp
    if (values.id) await setGroupMcp(values.id, mcpServers);
    message.success('已保存');
    emit('reload');
    drawerApi.close();
  } finally {
    drawerApi.lock(false);
  }
}
</script>

<template>
  <BasicDrawer :title="title" class="w-[520px]">
    <BasicForm />
  </BasicDrawer>
</template>
