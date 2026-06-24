<script setup lang="ts">
import { ref } from 'vue';

import { useVbenDrawer } from '@vben/common-ui';

import {
  Button,
  Empty,
  Input,
  InputNumber,
  message,
  Popconfirm,
  Select,
  Switch,
  Tag,
} from 'ant-design-vue';

import {
  type ApprovalFlow,
  deleteFlow,
  getFlow,
  listFlows,
  saveFlow,
} from '#/api/approval';
import { getRoles } from '#/api/admin';
import UserSelect from '#/components/business/UserSelect.vue';

import { APPROVER_TYPE_OPTIONS, MODE_OPTIONS } from './data';

interface EditNode {
  name: string;
  approverType: string;
  approverRef: string | undefined;
  mode: string;
  useCondition: boolean;
  condOp: string;
  condValue: number;
}
interface EditFlow {
  id?: string;
  key: string;
  name: string;
  description: string;
  enabled: boolean;
  nodes: EditNode[];
}

const COND_OPS = [
  { label: '大于 >', value: '>' },
  { label: '大于等于 ≥', value: '>=' },
  { label: '小于 <', value: '<' },
  { label: '小于等于 ≤', value: '<=' },
];

const flows = ref<ApprovalFlow[]>([]);
const roleOptions = ref<{ label: string; value: string }[]>([]);
const editing = ref<EditFlow | null>(null);
const saving = ref(false);

function blankNode(): EditNode {
  return {
    name: '',
    approverType: 'dept_manager',
    approverRef: undefined,
    mode: 'single',
    useCondition: false,
    condOp: '>',
    condValue: 0,
  };
}

async function loadFlows() {
  flows.value = await listFlows();
}

function newFlow() {
  editing.value = { key: '', name: '', description: '', enabled: true, nodes: [blankNode()] };
}

async function editFlow(id: string) {
  const f = await getFlow(id);
  editing.value = {
    id: f.id,
    key: f.key,
    name: f.name,
    description: f.description ?? '',
    enabled: f.enabled !== false,
    nodes: (f.nodes ?? []).map((n) => {
      const c: any = Array.isArray(n.condition) ? n.condition[0] : n.condition;
      return {
        name: n.name,
        approverType: n.approverType,
        approverRef: n.approverRef ?? undefined,
        mode: n.mode,
        useCondition: !!c,
        condOp: c?.op ?? '>',
        condValue: Number(c?.value ?? 0),
      };
    }),
  };
}

function addNode() {
  editing.value?.nodes.push(blankNode());
}
function removeNode(i: number) {
  editing.value?.nodes.splice(i, 1);
}
function moveNode(i: number, dir: number) {
  const a = editing.value?.nodes;
  if (!a) return;
  const j = i + dir;
  if (j < 0 || j >= a.length) return;
  [a[i], a[j]] = [a[j]!, a[i]!];
}

async function save() {
  const e = editing.value;
  if (!e) return;
  if (!e.key || !e.name) {
    message.warning('流程标识和名称必填');
    return;
  }
  if (!e.nodes.length) {
    message.warning('至少配置一个审批节点');
    return;
  }
  if (e.nodes.some((n) => !n.name)) {
    message.warning('每个节点都要填节点名称');
    return;
  }
  try {
    saving.value = true;
    await saveFlow({
      id: e.id,
      key: e.key,
      name: e.name,
      description: e.description,
      enabled: e.enabled,
      nodes: e.nodes.map((n) => ({
        name: n.name,
        approverType: n.approverType as any,
        approverRef: n.approverType === 'role' || n.approverType === 'user' ? n.approverRef : null,
        mode: n.mode as any,
        condition: n.useCondition
          ? { field: 'amount', op: n.condOp as any, value: Number(n.condValue) }
          : null,
      })),
    });
    message.success('已保存');
    editing.value = null;
    await loadFlows();
  } finally {
    saving.value = false;
  }
}

async function removeFlow(id: string) {
  await deleteFlow(id);
  message.success('已删除');
  await loadFlows();
}

const [BasicDrawer] = useVbenDrawer({
  footer: false,
  async onOpenChange(isOpen) {
    if (!isOpen) {
      editing.value = null;
      return;
    }
    editing.value = null;
    const [fl, roles] = await Promise.all([listFlows(), getRoles()]);
    flows.value = fl;
    roleOptions.value = (roles ?? []).map((r) => ({ label: r.name, value: r.key }));
  },
});
</script>

<template>
  <BasicDrawer title="审批流程配置" class="w-[640px]">
    <!-- 流程列表 -->
    <div v-if="!editing" class="space-y-3">
      <div class="flex justify-end">
        <Button type="primary" @click="newFlow">新建流程</Button>
      </div>
      <Empty v-if="!flows.length" description="还没有审批流程，点击右上角新建" />
      <div
        v-for="f in flows"
        :key="f.id"
        class="flex items-center justify-between rounded-md border border-border p-3"
      >
        <div>
          <div class="flex items-center gap-2">
            <span class="font-medium">{{ f.name }}</span>
            <Tag color="default">{{ f.key }}</Tag>
            <Tag :color="f.enabled === false ? 'red' : 'green'">
              {{ f.enabled === false ? '已停用' : '启用中' }}
            </Tag>
          </div>
          <div class="text-muted-foreground mt-1 text-xs">
            {{ f.nodeCount ?? 0 }} 个审批节点{{ f.description ? ` · ${f.description}` : '' }}
          </div>
        </div>
        <div class="flex gap-2">
          <Button size="small" @click="editFlow(f.id!)">编辑</Button>
          <Popconfirm title="确认删除该流程？" @confirm="removeFlow(f.id!)">
            <Button size="small" danger>删除</Button>
          </Popconfirm>
        </div>
      </div>
    </div>

    <!-- 流程编辑 -->
    <div v-else class="space-y-4">
      <div class="grid grid-cols-2 gap-3">
        <div>
          <div class="mb-1 text-sm">流程标识 (key)</div>
          <Input
            v-model:value="editing.key"
            :disabled="!!editing.id"
            placeholder="如 purchase_payment"
          />
        </div>
        <div>
          <div class="mb-1 text-sm">流程名称</div>
          <Input v-model:value="editing.name" placeholder="如 采购付款审批" />
        </div>
      </div>
      <div>
        <div class="mb-1 text-sm">说明</div>
        <Input v-model:value="editing.description" placeholder="可选" />
      </div>
      <div class="flex items-center gap-2">
        <span class="text-sm">启用</span>
        <Switch v-model:checked="editing.enabled" />
      </div>

      <div>
        <div class="mb-2 flex items-center justify-between">
          <span class="text-sm font-medium">审批节点（按顺序流转）</span>
          <Button size="small" @click="addNode">添加节点</Button>
        </div>
        <div class="space-y-3">
          <div
            v-for="(n, i) in editing.nodes"
            :key="i"
            class="rounded-md border border-border p-3"
          >
            <div class="mb-2 flex items-center justify-between">
              <span class="text-sm font-medium">节点 {{ i + 1 }}</span>
              <div class="flex gap-1">
                <Button size="small" :disabled="i === 0" @click="moveNode(i, -1)">上移</Button>
                <Button
                  size="small"
                  :disabled="i === editing.nodes.length - 1"
                  @click="moveNode(i, 1)"
                >
                  下移
                </Button>
                <Button size="small" danger @click="removeNode(i)">删除</Button>
              </div>
            </div>
            <div class="grid grid-cols-2 gap-2">
              <div>
                <div class="mb-1 text-xs text-muted-foreground">节点名称</div>
                <Input v-model:value="n.name" placeholder="如 部门负责人审批" />
              </div>
              <div>
                <div class="mb-1 text-xs text-muted-foreground">审批方式</div>
                <Select v-model:value="n.mode" :options="MODE_OPTIONS" class="w-full" />
              </div>
              <div>
                <div class="mb-1 text-xs text-muted-foreground">审批人</div>
                <Select
                  v-model:value="n.approverType"
                  :options="APPROVER_TYPE_OPTIONS"
                  class="w-full"
                />
              </div>
              <div>
                <div class="mb-1 text-xs text-muted-foreground">指定对象</div>
                <Select
                  v-if="n.approverType === 'role'"
                  v-model:value="n.approverRef"
                  :options="roleOptions"
                  placeholder="选择角色"
                  class="w-full"
                />
                <UserSelect
                  v-else-if="n.approverType === 'user'"
                  v-model:value="n.approverRef"
                  placeholder="选择审批人"
                  width="100%"
                />
                <span v-else class="text-muted-foreground text-xs leading-8">无需指定</span>
              </div>
            </div>
            <div class="mt-2 flex flex-wrap items-center gap-2">
              <Switch v-model:checked="n.useCondition" size="small" />
              <span class="text-xs">按金额触发</span>
              <template v-if="n.useCondition">
                <span class="text-muted-foreground text-xs">金额</span>
                <Select
                  v-model:value="n.condOp"
                  :options="COND_OPS"
                  size="small"
                  style="width: 130px"
                />
                <InputNumber v-model:value="n.condValue" :min="0" size="small" style="width: 120px" />
                <span class="text-muted-foreground text-xs">时才需要此节点</span>
              </template>
            </div>
          </div>
        </div>
      </div>

      <div class="flex justify-end gap-2 border-t border-border pt-3">
        <Button @click="editing = null">取消</Button>
        <Button type="primary" :loading="saving" @click="save">保存流程</Button>
      </div>
    </div>
  </BasicDrawer>
</template>
