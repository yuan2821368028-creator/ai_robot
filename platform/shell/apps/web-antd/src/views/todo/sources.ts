/**
 * 「我的待办」聚合来源注册表（可扩展）。
 * 每个模块出一个 provider：把自家「我的待处理」端点映射成统一 TodoItem 形状。
 * 加新模块待办 = 往 todoSources 加一条，待办页/角标零改动自动接入。
 *
 * 现已接：审批、PMS 项目逾期、HR 我的任务。
 * 待接（需各模块补一个「我的待办」端点 listMyTodos，再各加一条 provider）：
 *   采购协同（多数走审批，已含）、APS 待填报完工、WMS 待收/待拣/待发。
 * 终极态：provider 由各模块 module.manifest.ts 声明、后端 /todos/mine 自动聚合（同 AI 工具自动扫描装配）。
 */
import { bffGet } from '#/api/bff';

import { filterTodoSourcesByModules } from './source-filter';

export interface TodoItem {
  source: string;
  id: string;
  title: string;
  subtitle?: string;
  time?: string;
  /** 深链到我有权限的模块页（无内联动作时点击跳转）。 */
  link?: string;
  /** 有值则渲染内联「通过/驳回」（审批类）。 */
  approvalId?: string;
}

export interface TodoSource {
  key: string;
  label: string;
  color: string;
  /** 拉本来源的「我的待办」。meId = 当前用户 logto_id（用于按本人精确过滤的来源）。 */
  load: (meId: string) => Promise<TodoItem[]>;
  requiredModule?: string;
}

export const todoSources: TodoSource[] = [
  {
    key: 'approval',
    label: '待我审批',
    color: 'gold',
    async load() {
      const rows = (await bffGet<any[]>('/approvals?mine=1')) ?? [];
      return rows.map((r) => ({
        source: 'approval',
        id: String(r.id),
        title: r.title ?? r.flow ?? '审批事项',
        subtitle: `流程：${r.flow ?? '—'} · 发起人 ${r.initiator ?? '—'}`,
        time: r.createTime,
        approvalId: String(r.id),
      }));
    },
  },
  {
    key: 'pms',
    label: '项目逾期',
    color: 'red',
    requiredModule: 'pms',
    async load() {
      const wb = (await bffGet<any>('/pms/my-workbench')) ?? {};
      return (wb.overdue ?? []).map((o: any) => ({
        source: 'pms',
        id: `${o.projectId}-${o.kind}-${o.label}`,
        title: `${o.projectName} · ${o.label} 已逾期`,
        subtitle: `${o.projectNo} · 计划 ${o.planDate ?? '—'}`,
        time: o.planDate,
        link: '/pms/projects',
      }));
    },
  },
  {
    key: 'pms-design',
    label: '待我设计',
    color: 'purple',
    requiredModule: 'pms',
    // 规划组「待我设计」：端点带 pms:design:edit 门控，非规划组取回 403 → 上层 catch 成空，不展示。
    async load() {
      const rows = (await bffGet<any[]>('/pms/design/my-todos')) ?? [];
      return rows.map((r) => ({
        source: 'pms-design',
        id: `design-${r.projectId}`,
        title: `${r.projectName} · 待完成方案设计`,
        subtitle: `${r.projectNo}${r.status === 'draft' ? ' · 草稿进行中' : ''}`,
        link: `/pms/design?projectId=${r.projectId}`,
      }));
    },
  },
  {
    key: 'pms-milestone-review',
    label: '里程碑待审',
    color: 'cyan',
    requiredModule: 'pms',
    // 里程碑达成送审 → PMO 核对过程文档后通过/打回。端点带 gate:review 门控，非 PMO 取回 403 → 上层 catch 成空，不展示。
    async load() {
      const rows = (await bffGet<any[]>('/pms/monitor/pending-reviews')) ?? [];
      return rows.map((r) => ({
        source: 'pms-milestone-review',
        id: `msreview-${r.milestoneId}`,
        title: `${r.projectName} · ${r.milestoneName} 达成待审`,
        subtitle: `${r.projectNo ?? ''} · 过程文档 ${r.docCount} 份 · ${r.submittedByName ?? '提交人'} 送审`,
        time: r.submittedAt,
        link: `/pms/projects?id=${r.projectId}`,
      }));
    },
  },
  {
    key: 'hr',
    label: '我的任务',
    color: 'blue',
    requiredModule: 'hr',
    async load(meId) {
      if (!meId) return [];
      const rows =
        (await bffGet<any[]>(
          `/hr/tasks?status=todo&owner=${encodeURIComponent(meId)}`,
        )) ?? [];
      return rows.map((t) => ({
        source: 'hr',
        id: String(t.id),
        title: t.title ?? '任务',
        subtitle: `优先级 ${t.priority ?? '—'}${t.dueDate ? ` · 截止 ${t.dueDate}` : ''}`,
        time: t.dueDate,
        link: '/hr/tasks',
      }));
    },
  },
  {
    key: 'procurement',
    label: '待采购',
    color: 'orange',
    requiredModule: 'procurement',
    // 缺料请购：APS 齐套不足 → procurement.purchase_requirement(open)。
    // 端点带权限门控（procurement:requirement:read），无权用户取回 403 → 上层 catch 成空，不展示。
    async load() {
      const rows =
        (await bffGet<any[]>('/procurement/requirements?status=open')) ?? [];
      return rows.map((r) => ({
        source: 'procurement',
        id: String(r.id),
        title: `${r.skuCode ?? r.skuId} 缺口 ${r.shortageQty}`,
        subtitle: `缺料请购${r.requiredQty == null ? '' : ` · 需求 ${r.requiredQty}`}`,
        time: r.createdAt,
        link: '/procurement/requirements',
      }));
    },
  },
];

export async function getAvailableTodoSources() {
  const modules = await bffGet<Array<{ id: string }>>('/modules').catch(() => []);
  return filterTodoSourcesByModules(
    todoSources,
    modules.map((module) => module.id),
  );
}
