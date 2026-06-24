/**
 * APS(生产排产)业务接口。经 BFF 模块宿主挂载于 /api/aps/*。
 * requestClient 自动解包 {code,data,message} 并返回 data。
 */
import { requestClient } from '#/api/request';

// ── 生产组 ────────────────────────────────────────────────────────────────
export interface Team {
  id: string;
  name: string;
  leadUserId: null | string;
  leadName: null | string;
  baselineCapacity: number;
  deptPath: null | string;
  status: string;
  notes: null | string;
  memberCount?: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}
export interface TeamMember {
  id: string;
  teamId: string;
  userId: string;
  userName: null | string;
  role: null | string;
  active: boolean;
  joinedAt: null | string;
}
export const listTeams = (params?: { keyword?: string; status?: string }) =>
  requestClient.get<Team[]>('/aps/teams', { params });
export const getTeam = (id: string) => requestClient.get<Team>(`/aps/teams/${id}`);
export const createTeam = (data: {
  name: string;
  leadUserId?: string;
  baselineCapacity?: number;
  deptPath?: string;
  notes?: string;
}) => requestClient.post<Team>('/aps/teams', data);
export const updateTeam = (
  id: string,
  data: Partial<{
    name: string;
    leadUserId: string;
    baselineCapacity: number;
    deptPath: string;
    status: string;
    notes: string;
  }>,
) => requestClient.put<Team>(`/aps/teams/${id}`, data);
export const deleteTeam = (id: string) => requestClient.delete(`/aps/teams/${id}`);
export const listTeamMembers = (teamId: string) =>
  requestClient.get<TeamMember[]>(`/aps/teams/${teamId}/members`);
export const addTeamMember = (
  teamId: string,
  data: { userId: string; role?: string; joinedAt?: string },
) => requestClient.post<TeamMember>(`/aps/teams/${teamId}/members`, data);
export const removeTeamMember = (id: string) =>
  requestClient.delete(`/aps/team-members/${id}`);

// ── 生产订单 ────────────────────────────────────────────────────────────
export interface ProductionOrder {
  id: string;
  orderNo: string;
  projectId: null | string;
  customer: null | string;
  name: string;
  totalQty: number;
  completedQty: number;
  deliveryDate: null | string;
  priority: string;
  status: string;
  primaryTeamId: null | string;
  primaryTeamName: null | string;
  projectNo: null | string;
  projectName: null | string;
  flag: null | string;
  notes: null | string;
  componentCount?: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}
// PMS 项目投影(影子表 aps.project_ref),供订单选择项目。
export interface ProjectRef {
  projectId: string;
  projectNo: null | string;
  name: null | string;
  customer: null | string;
  status: null | string;
  lastMilestone: null | string;
}
export const listProjectRefs = (params?: { keyword?: string }) =>
  requestClient.get<ProjectRef[]>('/aps/projects', { params });
export const listOrders = (params?: {
  keyword?: string;
  status?: string;
  priority?: string;
}) => requestClient.get<ProductionOrder[]>('/aps/orders', { params });
export const getOrder = (id: string) =>
  requestClient.get<ProductionOrder>(`/aps/orders/${id}`);
export const createOrder = (data: {
  orderNo: string;
  name: string;
  customer?: string;
  projectId?: string;
  totalQty?: number;
  deliveryDate?: string;
  priority?: string;
  primaryTeamId?: string;
  notes?: string;
}) => requestClient.post<ProductionOrder>('/aps/orders', data);
export const updateOrder = (id: string, data: Record<string, any>) =>
  requestClient.put<ProductionOrder>(`/aps/orders/${id}`, data);
export const deleteOrder = (id: string) =>
  requestClient.delete(`/aps/orders/${id}`);

// ── 组件 ──────────────────────────────────────────────────────────────────
export interface Component {
  id: string;
  orderId: string;
  name: string;
  seq: number;
  totalQty: number;
  scheduledQty: number;
  completedQty: number;
  stdHoursPerUnit: number;
  materialStatus: string;
  materialEta: null | string;
  createdAt: string;
  updatedAt: string;
}
export const listComponents = (orderId: string) =>
  requestClient.get<Component[]>(`/aps/orders/${orderId}/components`);
export const createComponent = (
  orderId: string,
  data: {
    name: string;
    seq?: number;
    totalQty?: number;
    stdHoursPerUnit?: number;
    materialStatus?: string;
    materialEta?: string;
  },
) => requestClient.post<Component>(`/aps/orders/${orderId}/components`, data);
export const updateComponent = (id: string, data: Record<string, any>) =>
  requestClient.put<Component>(`/aps/components/${id}`, data);
export const deleteComponent = (id: string) =>
  requestClient.delete(`/aps/components/${id}`);

// ── 排产行 ────────────────────────────────────────────────────────────────
export interface ScheduleLine {
  id: string;
  componentId: string;
  componentName: null | string;
  orderId: null | string;
  teamId: string;
  date: string;
  qty: number;
  hours: number;
  status: string;
  reason: null | string;
  actualQty: null | number;
  actualHours: null | number;
  note: null | string;
  reportedBy: null | string;
  reportedAt: null | string;
}
export const listScheduleLines = (params?: {
  componentId?: string;
  teamId?: string;
  from?: string;
  to?: string;
  status?: string;
}) => requestClient.get<ScheduleLine[]>('/aps/schedule-lines', { params });
export const createScheduleLine = (data: {
  componentId: string;
  teamId: string;
  date: string;
  qty: number;
  hours: number;
  reason?: string;
}) => requestClient.post<ScheduleLine>('/aps/schedule-lines', data);
export const updateScheduleLine = (
  id: string,
  data: { qty?: number; hours?: number; reason?: string },
) => requestClient.put<ScheduleLine>(`/aps/schedule-lines/${id}`, data);
export const setScheduleLineStatus = (
  id: string,
  action: 'lock' | 'publish' | 'unlock',
) => requestClient.post<ScheduleLine>(`/aps/schedule-lines/${id}/status`, { action });
export const deleteScheduleLine = (id: string) =>
  requestClient.delete(`/aps/schedule-lines/${id}`);

// ── 负荷看板 ──────────────────────────────────────────────────────────────
export interface LoadCell {
  teamId: string;
  teamName: null | string;
  date: string;
  scheduledHours: number;
  capacityHours: number;
  ratio: number;
  band: 'critical' | 'ok' | 'overload' | 'tight' | 'underused';
}
export const getLoadBoard = (params: { from: string; to: string; teamId?: string }) =>
  requestClient.get<LoadCell[]>('/aps/load-board', { params });

// ── 完成填报 ──────────────────────────────────────────────────────────────
export const listCompletionLines = (params: { teamId: string; date: string }) =>
  requestClient.get<ScheduleLine[]>('/aps/completion', { params });
export const reportCompletion = (
  id: string,
  data: { actualQty: number; actualHours?: number; note?: string },
) => requestClient.post<ScheduleLine>(`/aps/schedule-lines/${id}/completion`, data);

// ── 班组 KPI ──────────────────────────────────────────────────────────────
export interface TeamScore {
  teamId: string;
  teamName: string | null;
  period: string;
  efficiency: number | null;
  quality: number | null;
  labor: number | null;
  delivery: number | null;
  fiveS: number | null;
  overall: number | null;
  rank: number | null;
  missingInput: string[];
  updatedAt: string;
}
export const listTeamScores = (params: { period: string }) =>
  requestClient.get<TeamScore[]>('/aps/scores', { params });
export const recomputeScores = (data: { period: string; teamId?: string }) =>
  requestClient.post('/aps/scores/recompute', data);
export const setTeamScoreManual = (data: {
  teamId: string;
  period: string;
  quality?: number;
  fiveS?: number;
}) => requestClient.post<TeamScore>('/aps/scores/manual', data);

// ── 风险告警 ──────────────────────────────────────────────────────────────
export interface Risk {
  id: string;
  kind: string;
  severity: string;
  subject: string;
  teamId: string | null;
  teamName: string | null;
  orderId: string | null;
  orderNo: string | null;
  triggerDate: string | null;
  message: string;
  ownerUserId: string | null;
  acknowledged: boolean;
  createdAt: string;
}
export const listRisks = (params?: {
  severity?: string;
  acknowledged?: boolean;
  kind?: string;
}) => requestClient.get<Risk[]>('/aps/risks', { params });
export const scanRisks = (data: { from: string; to: string }) =>
  requestClient.post<{ created: number; total: number }>('/aps/risks/scan', data);
export const acknowledgeRisk = (id: string) =>
  requestClient.post<Risk>(`/aps/risks/${id}/ack`, {});

// ── 生产仪表盘 ────────────────────────────────────────────────────────────
export interface DashboardSummary {
  teamCount: number;
  orderCount: number;
  orderCompletionRate: number;
  ordersByStatus: { status: string; count: number }[];
  openRiskCount: number;
  risksBySeverity: { severity: string; count: number }[];
  loadAvgRatio: number;
  overloadCells: number;
}
export const getDashboard = (params: { from: string; to: string }) =>
  requestClient.get<DashboardSummary>('/aps/dashboard', { params });

// ── 组件物料 BOM(P4) ─────────────────────────────────────────────────────
export interface ComponentMaterial {
  id: string;
  componentId: string;
  skuId: string;
  skuCode: string | null;
  qtyPerUnit: number;
  available: number;   // WMS 库存投影
  required: number;    // qtyPerUnit × 组件剩余产量
  shortage: number;    // max(required-available,0)
}
export const listMaterials = (componentId: string) =>
  requestClient.get<ComponentMaterial[]>(`/aps/components/${componentId}/materials`);
export const addMaterial = (
  componentId: string,
  data: { skuId: string; skuCode?: string; qtyPerUnit: number },
) => requestClient.post<ComponentMaterial>(`/aps/components/${componentId}/materials`, data);
export const updateMaterial = (id: string, data: { skuCode?: string; qtyPerUnit?: number }) =>
  requestClient.put<ComponentMaterial>(`/aps/materials/${id}`, data);
export const deleteMaterial = (id: string) => requestClient.delete(`/aps/materials/${id}`);

// ── 标准工时主数据(P5) ───────────────────────────────────────────────────
export interface StdOperation {
  id: string;
  code: string;
  name: string;
  stdHours: number;
  category: string | null;
  notes: string | null;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}
export const listStdOperations = (params?: { keyword?: string; active?: boolean }) =>
  requestClient.get<StdOperation[]>('/aps/std-operations', { params });
export const createStdOperation = (data: { code: string; name: string; stdHours: number; category?: string; notes?: string }) =>
  requestClient.post<StdOperation>('/aps/std-operations', data);
export const updateStdOperation = (id: string, data: Partial<{ name: string; stdHours: number; category: string; notes: string; active: boolean }>) =>
  requestClient.put<StdOperation>(`/aps/std-operations/${id}`, data);
export const deleteStdOperation = (id: string) => requestClient.delete(`/aps/std-operations/${id}`);

// ── 订单批量导入(P5) ─────────────────────────────────────────────────────
export interface BatchOrderRow { orderNo: string; name: string; customer?: string; totalQty?: number; deliveryDate?: string; priority?: string }
export interface BatchResult { created: number; errors: { row: number; message: string }[] }
export const batchCreateOrders = (rows: BatchOrderRow[]) =>
  requestClient.post<BatchResult>('/aps/orders/batch', { rows });
