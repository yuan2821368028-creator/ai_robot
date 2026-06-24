<script setup lang="ts">
import type { BotSettings } from '#/api/wecom-bot';

import { computed, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';

import { Page } from '@vben/common-ui';

import {
  Button,
  Card,
  Form,
  FormItem,
  Input,
  InputNumber,
  InputPassword,
  message,
  Select,
  SelectOption,
  Switch,
  Textarea,
} from 'ant-design-vue';

import { getSettings, updateSettings } from '#/api/wecom-bot';

type FieldType = 'number' | 'password' | 'select' | 'switch' | 'text' | 'textarea';

interface Field {
  key: keyof BotSettings;
  label: string;
  type: FieldType;
  placeholder?: string;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  required?: boolean;
  options?: { t: string; v: string }[];
}

interface Section {
  key: string;
  title: string;
  desc: string;
  fields: Field[];
}

/** 各分节字段定义。新增设置项只改这里 + api/wecom-bot.ts + 后端 settings.ts。 */
const SECTIONS: Section[] = [
  {
    key: 'llm',
    title: 'LLM',
    desc: '大模型网关(OpenAI 兼容)。',
    fields: [
      { key: 'llm_base_url', label: 'Base URL', type: 'text', placeholder: 'https://apikey.tgjqr.com/v1', required: true },
      { key: 'llm_api_key', label: 'API Key', type: 'password' },
      { key: 'llm_model', label: '模型', type: 'text', placeholder: 'gpt-5.5', required: true },
    ],
  },
  {
    key: 'decrypt',
    title: '企微解密',
    desc: '本地企微数据目录与解密 key(读群消息用)。改数据目录需重启运行时。',
    fields: [
      { key: 'wecom_data_dir', label: '数据目录(含 message.db / user.db)', type: 'text', placeholder: '/Users/.../WXWork/<acct>/Data', required: true },
      { key: 'wecom_key', label: '解密 Key(hex)', type: 'password' },
    ],
  },
  {
    key: 'global',
    title: '全局',
    desc: '兜底人设、触发前缀与防环。',
    fields: [
      { key: 'default_persona', label: '默认人设(无群人设时兜底)', type: 'textarea' },
      { key: 'wake_prefix', label: '触发前缀', type: 'text', placeholder: '/' },
      { key: 'bot_name', label: '机器人名字(叫名字也触发,按说话人权限)', type: 'text', placeholder: '小助手' },
      { key: 'ignore_senders', label: '忽略发送者(防环,逗号分隔)', type: 'text', placeholder: 'botid1,botid2' },
    ],
  },
  {
    key: 'rate',
    title: '限流与长消息',
    desc: '发送速率与超长消息处理。',
    fields: [
      { key: 'rate_limit_per_min', label: '每分钟发送上限(企微 webhook 限 20/分)', type: 'number', min: 1, max: 20 },
      {
        key: 'long_message_mode',
        label: '长消息处理',
        type: 'select',
        options: [
          { v: 'none', t: '不处理' },
          { v: 'segment', t: '分段发送' },
          { v: 'image', t: '转图片(待实现,回退分段)' },
        ],
      },
      { key: 'long_message_threshold', label: '长消息阈值(字符)', type: 'number', min: 100 },
    ],
  },
  {
    key: 'safety',
    title: '内容安全与联网',
    desc: '输出关键词过滤与联网搜索。',
    fields: [
      { key: 'content_safety_keywords', label: '内容安全关键词(命中打码,逗号/换行分隔)', type: 'textarea' },
      { key: 'web_search_enabled', label: '联网搜索', type: 'switch' },
      { key: 'web_search_key', label: 'Tavily Key', type: 'password' },
    ],
  },
  {
    key: 'agent',
    title: 'Agent',
    desc: 'Agent 工具循环参数。',
    fields: [
      { key: 'max_agent_step', label: '最大工具轮次', type: 'number', min: 1, max: 20 },
      { key: 'tool_call_timeout_ms', label: '工具调用超时(ms)', type: 'number', min: 1000, step: 1000 },
    ],
  },
  {
    key: 'advanced',
    title: '进阶',
    desc: '代理、日志与待支持能力。',
    fields: [
      { key: 'context_max_length', label: '多轮上下文长度(0=不保留)', type: 'number', min: 0 },
      { key: 'http_proxy', label: 'HTTP 代理', type: 'text', placeholder: 'http://127.0.0.1:7890' },
      {
        key: 'log_level',
        label: '日志级别',
        type: 'select',
        options: [
          { v: 'debug', t: 'debug' },
          { v: 'info', t: 'info' },
          { v: 'warn', t: 'warn' },
          { v: 'error', t: 'error' },
        ],
      },
      { key: 'vision_enabled', label: '图片理解(待图片消息支持)', type: 'switch', disabled: true },
      { key: 'voice_enabled', label: '语音识别(群内语音转文字)', type: 'switch' },
      { key: 'volc_api_key', label: '火山 API Key(新版控制台,推荐)', type: 'password', placeholder: '语音技术/豆包语音 → API Key 管理' },
      { key: 'volc_app_id', label: '火山 AppID(旧版,与 API Key 二选一)', type: 'text' },
      { key: 'volc_access_token', label: '火山 Access Token(旧版)', type: 'password' },
    ],
  },
  {
    key: 'm2m',
    title: 'ERP 服务账号',
    desc: '身份透传型 MCP server(如天工ERP)用 M2M(client_credentials)取服务 token,自动刷新。在 Logto 建机器人 M2M 应用后填这里。',
    fields: [
      { key: 'm2m_token_url', label: 'Token 端点', type: 'text', placeholder: 'https://<logto>/oidc/token' },
      { key: 'm2m_client_id', label: 'Client ID', type: 'text' },
      { key: 'm2m_client_secret', label: 'Client Secret', type: 'password' },
      { key: 'm2m_resource', label: 'Resource', type: 'text', placeholder: 'https://api.robot-erp.local' },
      { key: 'm2m_scope', label: 'Scope(可空)', type: 'text', placeholder: 'all' },
      { key: 'erp_api_base', label: 'ERP API 基址(代发私信/解析userid)', type: 'text', placeholder: 'https://platform.tegene.com/api' },
    ],
  },
];

const SECRET = new Set(['llm_api_key', 'web_search_key', 'wecom_key', 'm2m_client_secret', 'volc_access_token', 'volc_api_key']);

const route = useRoute();
const current = computed<Section>(
  () => SECTIONS.find((s) => route.path.endsWith(`/${s.key}`)) ?? SECTIONS[0]!,
);

const saving = ref(false);
const form = reactive<Record<string, any>>({});

async function load() {
  try {
    Object.assign(form, await getSettings());
  } catch {
    message.error('加载设置失败');
  }
}

async function save() {
  // 必填校验:标 required 的字段不能存成空(空字符串会覆盖默认值,悄悄毁运行时)。
  const missing = current.value.fields.filter(
    (f) => f.required && !String(form[f.key] ?? '').trim(),
  );
  if (missing.length) {
    message.error(`请填写:${missing.map((f) => f.label).join('、')}`);
    return;
  }
  saving.value = true;
  try {
    // 只提交当前分节的字段;机密留空或仍是掩码 → 不发送(不覆盖已存)。
    const patch: Record<string, unknown> = {};
    for (const f of current.value.fields) {
      const v = form[f.key];
      if (SECRET.has(f.key) && (!v || v === '********')) continue;
      patch[f.key] = v;
    }
    await updateSettings(patch as Partial<BotSettings>);
    message.success('已保存');
    await load();
  } catch {
    message.error('保存失败');
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<template>
  <Page auto-content-height :title="current.title" :description="current.desc">
    <Card :title="current.title">
      <template #extra>
        <Button type="primary" :loading="saving" @click="save">保存</Button>
      </template>
      <Form :model="form" layout="vertical">
        <FormItem
          v-for="f in current.fields"
          :key="f.key"
          :label="f.label"
          :required="f.required"
        >
          <Input
            v-if="f.type === 'text'"
            v-model:value="form[f.key]"
            :placeholder="f.placeholder"
          />
          <InputPassword
            v-else-if="f.type === 'password'"
            v-model:value="form[f.key]"
            placeholder="已设置则留空不改"
          />
          <InputNumber
            v-else-if="f.type === 'number'"
            v-model:value="form[f.key]"
            :max="f.max"
            :min="f.min"
            :step="f.step"
            style="width: 260px"
          />
          <Switch
            v-else-if="f.type === 'switch'"
            v-model:checked="form[f.key]"
            :disabled="f.disabled"
          />
          <Textarea
            v-else-if="f.type === 'textarea'"
            v-model:value="form[f.key]"
            :rows="3"
          />
          <Select
            v-else-if="f.type === 'select'"
            v-model:value="form[f.key]"
            style="width: 260px"
          >
            <SelectOption v-for="o in f.options" :key="o.v" :value="o.v">
              {{ o.t }}
            </SelectOption>
          </Select>
        </FormItem>
      </Form>
    </Card>
  </Page>
</template>
