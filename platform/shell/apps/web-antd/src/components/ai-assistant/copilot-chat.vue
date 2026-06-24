<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue';

import { IconifyIcon } from '@vben/icons';
import { useAccessStore } from '@vben/stores';

import { Button } from 'ant-design-vue';
import { marked } from 'marked';

import { requestClient } from '#/api/request';

import ChartBlock from './chart-block.vue';
import type { CopilotInstance } from './use-copilot';

const props = defineProps<{ copilot: CopilotInstance }>();

const accessStore = useAccessStore();
const AI_URL =
  import.meta.env.VITE_AI_GATEWAY_URL ?? 'http://localhost:8790/ai/chat';

const { messages, input, handleSubmit, isLoading, error, addToolResult } =
  props.copilot;

const bodyRef = ref<HTMLElement>();
// 正在处理（确认/取消）的写工具调用，避免重复点击
const handling = ref<Set<string>>(new Set());

// 写工具清单：toolName → { method, path, description }，来自 ai-gateway /ai/write-tools。
type WriteTool = { name: string; method: string; path: string; description: string };
const writeTools = ref<Record<string, WriteTool>>({});
const WRITE_TOOLS_URL = AI_URL.replace(/\/ai\/chat$/, '/ai/write-tools');
function isWriteTool(name?: string) {
  return !!name && name in writeTools.value;
}
onMounted(async () => {
  try {
    const r = await fetch(WRITE_TOOLS_URL, {
      headers: { Authorization: `Bearer ${accessStore.accessToken}` },
    });
    const j = await r.json().catch(() => null);
    for (const t of (j?.tools ?? []) as WriteTool[]) writeTools.value[t.name] = t;
  } catch {
    // 取不到写工具清单时仅影响"AI 代写"确认卡片；问数不受影响
  }
});

marked.setOptions({ breaks: true, gfm: true });
function renderMd(text: string) {
  return marked.parse(text ?? '') as string;
}

// 把助手内容拆成「markdown 段」与「图表段」。AI 用 ```chart\n{json}\n``` 输出图表规格，
// 前端用 ChartBlock 渲染成主题化 SVG/条形图（数据来自真实查询，前端只负责画）。
type Segment = { type: 'md'; text: string } | { type: 'chart'; spec: any };
const CHART_TYPES = new Set(['bar', 'pie', 'progress']);
// 不死磕 ```chart 标签：任何代码块（```chart / ```json / 裸 ```），只要解析出
// {type ∈ pie|bar|progress, data:[]} 就当图渲染；否则原样保留为 markdown 代码块。
function parseSegments(content: string): Segment[] {
  const segs: Segment[] = [];
  const re = /```[^\n`]*\r?\n?([\s\S]*?)```/g;
  let last = 0;
  let m: null | RegExpExecArray;
  while ((m = re.exec(content)) !== null) {
    let spec: any = null;
    try {
      const obj = JSON.parse(m[1]!.trim());
      if (obj && CHART_TYPES.has(obj.type) && Array.isArray(obj.data)) spec = obj;
    } catch {
      // 非 JSON 或流式未闭合 → 不当图
    }
    if (spec) {
      if (m.index > last) segs.push({ type: 'md', text: content.slice(last, m.index) });
      segs.push({ type: 'chart', spec });
      last = re.lastIndex;
    }
    // 非图代码块：不前移 last，保留在 md 片段里由 marked 正常渲染
  }
  if (last < content.length) segs.push({ type: 'md', text: content.slice(last) });
  return segs;
}

watch(
  messages,
  async () => {
    await nextTick();
    bodyRef.value?.scrollTo({ top: bodyRef.value.scrollHeight, behavior: 'smooth' });
  },
  { deep: true },
);

function send() {
  if (!input.value?.trim() || isLoading.value) return;
  handleSubmit();
}

const FIELD_LABEL: Record<string, string> = {
  name: '名称',
  title: '标题',
  customer: '客户',
  projectType: '类型',
  contractAmount: '合同额',
  priority: '优先级',
  planStart: '计划开始',
  planEnd: '计划结束',
  description: '描述',
  warehouseId: '仓库',
  supplierName: '供应商',
  departmentName: '部门',
  requesterName: '领用人',
  projectCode: '项目编号',
  weekStart: '周起始',
  content: '内容',
  ownerId: '负责人',
  assigneeId: '处理人',
};

function cardFields(args: Record<string, any>) {
  return Object.entries(args ?? {})
    .filter(([, v]) => v !== null && v !== undefined && v !== '')
    .map(([k, v]) => ({
      label: FIELD_LABEL[k] ?? k,
      value: typeof v === 'object' ? JSON.stringify(v) : String(v),
    }));
}

function writeToolTitle(name?: string) {
  return (name && writeTools.value[name]?.description) || '确认执行该操作';
}

// 确认 → 按写工具清单映射端点，以当前用户身份调 BFF 落库（权限+校验+审计）
async function confirmWrite(
  toolCallId: string,
  toolName: string,
  args: Record<string, any>,
) {
  const spec = writeTools.value[toolName];
  if (!spec || handling.value.has(toolCallId)) return;
  handling.value.add(toolCallId);
  try {
    // 路径参数从 args 抽出替换进 path（与网关读工具的 path 替换规则一致），其余作为 body。
    let path = spec.path;
    const body: Record<string, any> = {};
    for (const [k, v] of Object.entries(args ?? {})) {
      if (path.includes(`:${k}`))
        path = path.replace(`:${k}`, encodeURIComponent(String(v)));
      else body[k] = v;
    }
    // 走 requestClient：统一鉴权/401 刷新/信封解包，返回已解包的 data（出错抛异常）。
    const data = await requestClient.request(path, {
      method: spec.method,
      data: body,
    });
    addToolResult({ toolCallId, result: { created: true, data } });
  } catch (e) {
    addToolResult({
      toolCallId,
      result: { created: false, error: (e as Error).message },
    });
  } finally {
    handling.value.delete(toolCallId);
  }
}

function cancelWrite(toolCallId: string) {
  addToolResult({ toolCallId, result: { created: false, cancelled: true } });
}
</script>

<template>
  <div class="cc-wrap">
    <div ref="bodyRef" class="cc-body">
      <div v-if="messages.length === 0" class="ai-welcome">
        <div class="ai-welcome-logo"><IconifyIcon icon="lucide:sparkles" class="size-7" /></div>
        <div class="ai-welcome-t">你好，我是天工群聊机器人助手</div>
        <div class="ai-welcome-d">管群聊 · 配机器人 · 查业务/MCP · 辅助配置</div>
        <div class="ai-chips">
          <span class="ai-chip-eg">怎么配置一个企微群机器人?</span>
          <span class="ai-chip-eg">群消息怎么解密读取?</span>
          <span class="ai-chip-eg">MCP 工具怎么接?</span>
        </div>
      </div>

      <div v-for="m in messages" :key="m.id" class="ai-row" :class="m.role">
        <div v-if="m.role === 'assistant'" class="ai-avatar">
          <IconifyIcon icon="lucide:sparkles" class="size-4" />
        </div>
        <div class="ai-col">
          <div
            v-if="m.content && m.role === 'assistant'"
            class="ai-bubble assistant ai-md"
          >
            <template v-for="(seg, si) in parseSegments(m.content)" :key="si">
              <ChartBlock v-if="seg.type === 'chart'" :spec="seg.spec" />
              <div v-else v-html="renderMd(seg.text)"></div>
            </template>
          </div>
          <div v-else-if="m.content" class="ai-bubble" :class="m.role">{{ m.content }}</div>

          <template v-for="t in m.toolInvocations ?? []" :key="t.toolCallId">
            <div
              v-if="isWriteTool(t.toolName) && t.state !== 'result'"
              class="ai-confirm"
            >
              <div class="ai-confirm-h">
                <IconifyIcon icon="lucide:shield-alert" class="size-4" />
                {{ writeToolTitle(t.toolName) }}
              </div>
              <div class="ai-confirm-body">
                <div v-for="f in cardFields(t.args)" :key="f.label" class="ai-kv">
                  <span class="ai-k">{{ f.label }}</span>
                  <span class="ai-v">{{ f.value }}</span>
                </div>
              </div>
              <div class="ai-confirm-foot">
                <Button size="small" :disabled="handling.has(t.toolCallId)" @click="cancelWrite(t.toolCallId)">取消</Button>
                <Button type="primary" size="small" :loading="handling.has(t.toolCallId)" @click="confirmWrite(t.toolCallId, t.toolName, t.args)">确认执行</Button>
              </div>
            </div>

            <div v-else class="ai-toolchip">
              <IconifyIcon
                :icon="isWriteTool(t.toolName) ? ((t as any).result?.created ? 'lucide:check-circle-2' : 'lucide:circle-slash') : 'lucide:search'"
                class="size-[13px]"
              />
              <span>{{ t.toolName }}</span>
              <span class="ai-toolchip-s">{{ isWriteTool(t.toolName) ? ((t as any).result?.created ? '已执行' : '已取消') : '已查询' }}</span>
            </div>
          </template>
        </div>
      </div>

      <div v-if="isLoading" class="ai-row assistant">
        <div class="ai-avatar"><IconifyIcon icon="lucide:sparkles" class="size-4" /></div>
        <div class="ai-typing"><span></span><span></span><span></span></div>
      </div>
      <div v-if="error" class="ai-err">出错了：{{ error.message }}</div>
    </div>

    <div class="ai-input">
      <input v-model="input" placeholder="问点什么，或让我帮你建项目…" @keydown.enter.prevent="send" />
      <Button type="primary" :disabled="isLoading || !input?.trim()" @click="send">发送</Button>
    </div>
  </div>
</template>

<style scoped>
.cc-wrap {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}
.cc-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 14px;
  padding: 18px;
  overflow-y: auto;
}
.ai-welcome {
  display: flex;
  flex-direction: column;
  gap: 8px;
  align-items: center;
  padding: 28px 12px;
  text-align: center;
}
.ai-welcome-logo {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  margin-bottom: 4px;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 12%);
  border-radius: 14px;
}
.ai-welcome-t {
  font-size: 15px;
  font-weight: 600;
  color: hsl(var(--foreground));
}
.ai-welcome-d {
  font-size: 12.5px;
  line-height: 1.7;
  color: hsl(var(--muted-foreground));
}
.ai-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
  margin-top: 10px;
}
.ai-chip-eg {
  padding: 5px 11px;
  font-size: 12px;
  color: hsl(var(--foreground));
  background: hsl(var(--accent));
  border-radius: 9999px;
}
.ai-row {
  display: flex;
  gap: 10px;
  align-items: flex-start;
}
.ai-row.user {
  flex-direction: row-reverse;
}
.ai-avatar {
  display: flex;
  flex-shrink: 0;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  color: #fff;
  background: linear-gradient(135deg, hsl(var(--primary)), hsl(var(--primary) / 75%));
  border-radius: 9px;
}
.ai-col {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-width: 82%;
}
.ai-row.user .ai-col {
  align-items: flex-end;
}
.ai-bubble {
  padding: 10px 14px;
  font-size: 14px;
  line-height: 1.7;
  word-break: break-word;
  white-space: pre-wrap;
  border-radius: 12px;
}
.ai-bubble.assistant {
  color: hsl(var(--foreground));
  background: hsl(var(--accent));
  border-top-left-radius: 4px;
}
.ai-bubble.user {
  color: #fff;
  background: hsl(var(--primary));
  border-top-right-radius: 4px;
}
/* markdown 气泡交给 HTML 元素自己排版:不能继承 .ai-bubble 的 pre-wrap,
   否则 marked 输出在块元素之间的换行符会被当成真实空行,撑出大片空白。 */
.ai-bubble.ai-md {
  white-space: normal;
}
.ai-md :deep(p) {
  margin: 0 0 4px;
}
.ai-md :deep(p:last-child) {
  margin-bottom: 0;
}
.ai-md :deep(ul),
.ai-md :deep(ol) {
  margin: 4px 0 8px;
  padding-left: 20px;
}
.ai-md :deep(li) {
  margin: 2px 0;
}
.ai-md :deep(code) {
  padding: 1px 5px;
  font-family: var(--font-mono, monospace);
  font-size: 12.5px;
  background: hsl(var(--muted) / 70%);
  border-radius: 4px;
}
.ai-md :deep(pre) {
  padding: 10px 12px;
  margin: 6px 0;
  overflow-x: auto;
  background: hsl(var(--muted) / 70%);
  border-radius: 8px;
}
.ai-md :deep(pre code) {
  padding: 0;
  background: none;
}
.ai-md :deep(table) {
  display: block;
  width: 100%;
  margin: 8px 0;
  overflow-x: auto;
  font-size: 13px;
  border: 1px solid hsl(var(--border));
  border-radius: 8px;
  border-collapse: collapse;
}
.ai-md :deep(th),
.ai-md :deep(td) {
  padding: 7px 11px;
  text-align: left;
  white-space: nowrap;
  border-bottom: 1px solid hsl(var(--border));
}
.ai-md :deep(tr:last-child td) {
  border-bottom: none;
}
.ai-md :deep(th) {
  font-weight: 600;
  color: hsl(var(--foreground));
  background: hsl(var(--muted) / 60%);
}
.ai-md :deep(tbody tr:nth-child(even)) {
  background: hsl(var(--muted) / 25%);
}
.ai-md :deep(td) {
  color: hsl(var(--foreground));
}
.ai-md :deep(a) {
  color: hsl(var(--primary));
  text-decoration: underline;
}
.ai-md :deep(h1),
.ai-md :deep(h2),
.ai-md :deep(h3) {
  margin: 8px 0 4px;
  font-size: 14px;
  font-weight: 600;
}
.ai-md :deep(strong) {
  font-weight: 600;
}
.ai-toolchip {
  display: inline-flex;
  gap: 6px;
  align-items: center;
  align-self: flex-start;
  padding: 4px 10px;
  font-size: 12px;
  color: hsl(var(--muted-foreground));
  background: hsl(var(--muted) / 50%);
  border: 1px solid hsl(var(--border));
  border-radius: 8px;
}
.ai-toolchip-s {
  color: hsl(var(--primary));
}
.ai-confirm {
  width: 100%;
  overflow: hidden;
  background: hsl(var(--card));
  border: 1px solid hsl(var(--primary) / 45%);
  border-radius: 12px;
}
.ai-confirm-h {
  display: flex;
  gap: 7px;
  align-items: center;
  padding: 9px 14px;
  font-size: 13px;
  font-weight: 600;
  color: hsl(var(--primary));
  background: hsl(var(--primary) / 10%);
}
.ai-confirm-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px 14px;
}
.ai-kv {
  display: flex;
  gap: 10px;
  font-size: 13px;
}
.ai-k {
  flex-shrink: 0;
  width: 72px;
  color: hsl(var(--muted-foreground));
}
.ai-v {
  color: hsl(var(--foreground));
  word-break: break-word;
}
.ai-confirm-foot {
  display: flex;
  gap: 8px;
  justify-content: flex-end;
  padding: 10px 14px;
  border-top: 1px solid hsl(var(--border));
}
.ai-typing {
  display: flex;
  gap: 4px;
  align-items: center;
  padding: 12px 14px;
  background: hsl(var(--accent));
  border-radius: 12px;
  border-top-left-radius: 4px;
}
.ai-typing span {
  width: 6px;
  height: 6px;
  background: hsl(var(--muted-foreground));
  border-radius: 9999px;
  animation: ai-bounce 1.2s infinite;
}
.ai-typing span:nth-child(2) {
  animation-delay: 0.2s;
}
.ai-typing span:nth-child(3) {
  animation-delay: 0.4s;
}
@keyframes ai-bounce {
  0%, 60%, 100% { opacity: 0.3; transform: translateY(0); }
  30% { opacity: 1; transform: translateY(-4px); }
}
.ai-err {
  font-size: 12.5px;
  color: #f5222d;
}
.ai-input {
  display: flex;
  gap: 10px;
  padding: 14px 16px;
  border-top: 1px solid hsl(var(--border));
}
.ai-input input {
  flex: 1;
  padding: 9px 14px;
  font-size: 14px;
  color: hsl(var(--foreground));
  background: hsl(var(--background));
  border: 1px solid hsl(var(--border));
  border-radius: 10px;
  outline: none;
}
.ai-input input:focus {
  border-color: hsl(var(--primary) / 60%);
}
</style>
