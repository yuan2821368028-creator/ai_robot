<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';

import { Page } from '@vben/common-ui';

import {
  Card,
  Col,
  Empty,
  List,
  ListItem,
  Row,
  Statistic,
  Tag,
} from 'ant-design-vue';

import { bffGet } from '#/api/bff';

const router = useRouter();

const me = ref<any>(null);
const stats = ref<{ depts: number; roles: number; users: number }>();
const mods = ref<any[]>([]);
const permCount = ref(0);
const audits = ref<any[]>([]);
const approvals = ref<any[]>([]);

const STATE = {
  pending: { color: 'gold', text: '待审批' },
  approved: { color: 'green', text: '已通过' },
  rejected: { color: 'red', text: '已驳回' },
} as Record<string, { color: string; text: string }>;

const pendingCount = computed(
  () => approvals.value.filter((a) => (a.state ?? a.status) === 'pending').length,
);

// 审计动作码 → 人话。格式 module:resource:verb（如 procurement:order:create）。
const VERB: Record<string, string> = {
  create: '新建', update: '更新', edit: '编辑', delete: '删除', remove: '删除',
  read: '查看', get: '查看', query: '查询', list: '查询', view: '查看',
  review: '审批', approve: '通过', reject: '驳回', submit: '提交', finalize: '完结',
  assign: '指派', compute: '重算', recompute: '重算', cancel: '取消', export: '导出',
  import: '导入', ship: '发货', pick: '拣货', receive: '收货', putaway: '上架',
  transfer: '调拨', chat: '对话', comment: '评论', manage: '管理',
};
const MODULE: Record<string, string> = {
  procurement: '采购', pms: '项目', hr: '人力', wms: '仓储', aps: '排产',
  ai: 'AI', system: '系统', admin: '系统', platform: '平台', monitor: '监控',
  file: '文件', files: '文件', approval: '审批',
};
const RES: Record<string, string> = {
  order: '订单', project: '项目', contract: '合同', supplier: '供应商', task: '任务',
  batch: '批次', goal: '目标', report: '周报', reward: '奖惩', performance: '绩效',
  warehouse: '仓库', slot: '库位', sku: '物料', receipt: '收货单', outbound: '出库单',
  inventory: '库存', team: '生产组', component: '组件', user: '用户', role: '角色',
  dept: '部门', menu: '菜单', config: '参数', notice: '公告', meeting: '会议',
  ticket: '工单', document: '文档', milestone: '里程碑', gate: '阶段门',
};

/** 把审计动作翻成人话；无法识别则原样返回。 */
function labelAction(a: string): string {
  if (!a) return '操作';
  const seg = a.split(':');
  const m = seg[0]!;
  if (seg.length >= 3) {
    return `${MODULE[m] ?? m} · ${VERB[seg[2]!] ?? seg[2]}${RES[seg[1]!] ?? seg[1]}`;
  }
  if (seg.length === 2) {
    return `${MODULE[m] ?? m} ${VERB[seg[1]!] ?? RES[seg[1]!] ?? seg[1]}`;
  }
  return a;
}

/** 最近操作：滤掉路径式/审计自身的噪音，只留业务能力码，翻成人话。 */
const recentOps = computed(() =>
  audits.value
    .filter((it) => {
      const a = String(it?.action ?? '');
      return a && !a.includes('/') && !a.startsWith('audit');
    })
    .slice(0, 8)
    .map((it) => ({ ...it, label: labelAction(String(it.action)) })),
);

async function safe<T>(p: Promise<T>, fallback: T): Promise<T> {
  try {
    return await p;
  } catch {
    return fallback;
  }
}

onMounted(async () => {
  const [m, s, mo, p, au, ap] = await Promise.all([
    safe(bffGet<any>('/me'), null),
    safe(bffGet<any>('/admin/stats'), undefined),
    safe(bffGet<any[]>('/modules'), []),
    safe(bffGet<{ permissions: string[] }>('/me/permissions'), { permissions: [] }),
    safe(bffGet<{ items: any[] }>('/audit?limit=8'), { items: [] }),
    safe(bffGet<any[]>('/approvals'), []),
  ]);
  me.value = m;
  stats.value = s;
  mods.value = mo;
  permCount.value = p.permissions?.length ?? 0;
  audits.value = au.items ?? [];
  approvals.value = Array.isArray(ap) ? ap : [];
});

function go(path: string) {
  if (path) router.push(path);
}
</script>

<template>
  <Page>
    <!-- 欢迎条 -->
    <Card class="mb-3" :body-style="{ padding: '20px 24px' }">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div class="text-lg font-semibold">
            你好，{{ me?.name ?? me?.id ?? '—' }}
          </div>
          <div class="text-muted-foreground mt-1 text-sm">
            <Tag v-for="r in me?.roles ?? []" :key="r" color="blue">{{ r }}</Tag>
            <span v-if="me?.dept" class="ml-1">{{ me.dept }}</span>
            <span class="ml-1">· 租户 {{ me?.tenantId ?? 'default' }}</span>
          </div>
        </div>
      </div>
    </Card>

    <!-- 统计卡：响应式，窄屏自动换行 -->
    <Row :gutter="[12, 12]" class="mb-3">
      <Col v-for="s in [
        { t: '用户', v: stats?.users ?? 0 },
        { t: '部门', v: stats?.depts ?? 0 },
        { t: '角色', v: stats?.roles ?? 0 },
        { t: '接入模块', v: mods.length },
        { t: '我的权限', v: permCount },
        { t: '待我审批', v: pendingCount },
      ]" :key="s.t" :xs="12" :sm="8" :lg="4">
        <Card><Statistic :title="s.t" :value="s.v" /></Card>
      </Col>
    </Row>

    <Row :gutter="12">
      <!-- 最近操作 -->
      <Col :span="14">
        <Card title="最近操作" size="small" class="h-full">
          <List :data-source="recentOps" size="small">
            <template #renderItem="{ item }">
              <ListItem>
                <div class="flex w-full items-center justify-between gap-2">
                  <span class="truncate">{{ item.label }}</span>
                  <span class="text-muted-foreground shrink-0 text-xs">
                    {{ item.actor }} · {{ item.ts }}
                  </span>
                </div>
              </ListItem>
            </template>
          </List>
          <Empty v-if="recentOps.length === 0" :image="Empty.PRESENTED_IMAGE_SIMPLE" description="暂无操作记录" />
        </Card>
      </Col>

      <!-- 待我审批 + 模块入口 -->
      <Col :span="10">
        <Card title="待我审批" size="small" class="mb-3">
          <List :data-source="approvals.filter((a) => (a.state ?? a.status) === 'pending').slice(0, 5)" size="small">
            <template #renderItem="{ item }">
              <ListItem class="cursor-pointer" @click="go('/platform/approval')">
                <div class="flex w-full items-center justify-between gap-2">
                  <span class="truncate">{{ item.title ?? item.flow ?? item.id }}</span>
                  <Tag :color="STATE[item.state ?? item.status]?.color">
                    {{ STATE[item.state ?? item.status]?.text ?? (item.state ?? item.status) }}
                  </Tag>
                </div>
              </ListItem>
            </template>
          </List>
          <Empty v-if="pendingCount === 0" :image="Empty.PRESENTED_IMAGE_SIMPLE" description="没有待办审批" />
        </Card>

        <Card title="业务模块" size="small">
          <div class="flex flex-wrap gap-2">
            <div
              v-for="m in mods"
              :key="m.id"
              class="bg-accent hover:bg-accent/70 cursor-pointer rounded-md px-3 py-2 text-sm transition-colors"
              @click="go(m.basePath)"
            >
              <strong>{{ m.name }}</strong>
              <span class="text-muted-foreground ml-1">{{ m.domain }}</span>
            </div>
            <p v-if="mods.length === 0" class="text-muted-foreground text-sm">
              还没有接入业务模块（或被 feature flag 关闭）。
            </p>
          </div>
        </Card>
      </Col>
    </Row>
  </Page>
</template>
