/**
 * PMS（项目管理）业务接口。经 BFF 模块宿主挂载于 /api/pms/*。
 * requestClient 自动解包 {code,data,message} 信封并返回 data。
 */
import { requestClient } from '#/api/request';

export type ProjectStatus = 'active' | 'closed' | 'delivering' | 'draft';

export interface Project {
  id: string;
  projectNo: string;
  name: string;
  customer: string;
  region: null | string;
  projectType: string;
  status: ProjectStatus;
  priority: string;
  progress: number;
  health: string;
  currentGate: null | string;
  contractAmount: null | number;
  deliveryBudget: null | number;
  deliveryCost: null | number;
  managerId: null | string;
  managerName: null | string;
  planStart: null | string;
  planEnd: null | string;
  description: null | string;
  siteAddress: null | string;
  mechInstallEngineer: null | string;
  elecDebugEngineer: null | string;
  elecInstallEngineer: null | string;
  /** 验收节点（多选）：kpi | preliminary | final。 */
  acceptanceNodes: string[];
  /** 派生：当前阶段（首个未达成里程碑 value；全达成为 null）。 */
  currentStage: null | string;
  /** 派生：运营状态 投运 | 在建。 */
  operatingStatus: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

/** 验收节点多选项。 */
export const ACCEPTANCE_NODES = [
  { value: 'kpi', label: 'KPI' },
  { value: 'preliminary', label: '初验' },
  { value: 'final', label: '终验' },
];

export interface ProjectMember {
  id: string;
  projectId: string;
  userId: string;
  userName: null | string;
  projectRole: string;
  createdAt: string;
}

export interface StageGate {
  id: string;
  projectId: string;
  gate: string;
  decision: 'passed' | 'rejected';
  reviewerId: string;
  comment: null | string;
  reviewedAt: string;
}

export interface ProjectDetail extends Project {
  members: ProjectMember[];
  gates: StageGate[];
}

export interface Overview {
  total: number;
  draft: number;
  active: number;
  delivering: number;
  closed: number;
  totalContract: number;
  riskCount: number;
  avgProgress: number;
  byCustomer: { customer: string; count: number; amount: number }[];
  byType: { projectType: string; count: number }[];
}

export const listProjects = (params?: {
  customer?: string;
  keyword?: string;
  projectType?: string;
  status?: string;
}) => requestClient.get<Project[]>('/pms/projects', { params });

export const getOverview = () => requestClient.get<Overview>('/pms/overview');

export interface PortfolioBoard {
  total: number;
  active: number;
  closed: number;
  operating: number;
  avgProgress: number;
  byCustomer: { customer: string; count: number; avgProgress: number }[];
  byRegion: { region: string; count: number }[];
  byManager: { manager: string; count: number; avgProgress: number }[];
  rhythmByPhase: { phase: string; label: string; achieved: number; total: number }[];
  overdueCount: number;
}
export const getPortfolioBoard = () =>
  requestClient.get<PortfolioBoard>('/pms/portfolio-board');
export const getProgressMatrix = () =>
  requestClient.get<MonitorMatrixRow[]>('/pms/progress-matrix');

export interface Dashboard {
  pnl: { contract: number; cost: number; profit: number; margin: number };
  cashflow: { plan: number; received: number; pending: number; rate: number };
  topProfit: {
    id: string;
    projectNo: string;
    name: string;
    customer: string;
    contract: number;
    cost: number;
    profit: number;
    margin: number;
  }[];
  riskCount: number;
}
export const getDashboard = () =>
  requestClient.get<Dashboard>('/pms/dashboard');

export interface GateBoardItem {
  id: string;
  projectNo: string;
  name: string;
  customer: string;
  status: string;
  health: string;
  currentGate: null | string;
  passedGates: string[];
}
export const getGateBoard = () =>
  requestClient.get<GateBoardItem[]>('/pms/gate-board');

export interface Capacity {
  threshold: number;
  peak: number;
  overWeeks: number;
  weeks: { week: string; count: number }[];
  projects: {
    id: string;
    projectNo: string;
    name: string;
    customer: string;
    status: string;
    planStart: string;
    planEnd: string;
  }[];
}
export const getCapacity = () => requestClient.get<Capacity>('/pms/capacity');

/** 9 个节奏阶段 key → 中文标签（与后端 RHYTHM_PHASES 同步；尾段 9~12 归 aftersales）。 */
export const RHYTHM_PHASE_LABEL: Record<string, string> = {
  engineering_design: '工程设计',
  procurement: '采购备货',
  production: '工厂生产',
  packing_shipping: '包装运输',
  site_install: '现场安装',
  unit_debug: '单机调试',
  system_debug: '系统调试',
  self_test: '业务自测',
  aftersales: '售后陪产',
};

export interface ResourceLimit {
  id: string;
  rhythmPhase: string;
  maxConcurrent: number;
  note: null | string;
}
export const getResourceLimits = () =>
  requestClient.get<ResourceLimit[]>('/pms/resource-limits');
export const updateResourceLimits = (
  items: { rhythmPhase: string; maxConcurrent: number; note?: null | string }[],
) => requestClient.put('/pms/resource-limits', { items });

export interface CapacityMatrix {
  weeks: string[];
  rows: { phase: string; label: string; limit: number; cells: { load: number; projects: { projectNo: string; name: string }[] }[] }[];
  highRisk: {
    phase: string;
    label: string;
    week: string;
    load: number;
    limit: number;
    ratio: number;
  }[];
  weeklyTrend: {
    week: string;
    total: number;
    peakPhase: null | string;
    overPhases: number;
  }[];
}
export const getCapacityMatrix = () =>
  requestClient.get<CapacityMatrix>('/pms/capacity-matrix');

export interface SimMatrix {
  weeks: string[];
  rows: { phase: string; label: string; limit: number; base: number[]; sim: number[] }[];
  newHotspots: { phase: string; label: string; week: string; base: number; sim: number; limit: number }[];
}
export const simulateCapacity = (body: { templateId: string; t0: string }) =>
  requestClient.post<SimMatrix>('/pms/capacity-simulate', body);

export interface ResourceMatrix {
  weeks: string[];
  rows: { role: string; label: string; capacity: number; cells: number[] }[];
  highLoad: { role: string; label: string; week: string; load: number; capacity: number; ratio: number }[];
}
export const getResourceMatrix = () =>
  requestClient.get<ResourceMatrix>('/pms/resource-matrix');

export interface OverdueMilestone {
  projectId: string;
  projectNo: string;
  projectName: string;
  health: string;
  milestoneType: string;
  name: string;
  ownerName: null | string;
  planDate: string;
  overdueDays: number;
}
export const getOverdueMilestones = () =>
  requestClient.get<OverdueMilestone[]>('/pms/overdue-milestones');

export interface Alert {
  projectId: string;
  projectNo: string;
  projectName: string;
  type: string;
  level: 'high' | 'medium';
  detail: string;
}
export const getAlerts = () => requestClient.get<Alert[]>('/pms/alerts');

export interface ReceivableLedgerRow {
  id: string;
  projectId: string;
  projectNo: string;
  projectName: string;
  customer: string;
  name: string;
  planAmount: number;
  actualAmount: null | number;
  planDate: null | string;
  actualDate: null | string;
  status: 'invoiced' | 'pending' | 'received';
}
export const getReceivableLedger = (params?: { status?: string; customer?: string }) =>
  requestClient.get<ReceivableLedgerRow[]>('/pms/receivable-ledger', { params });

export interface Workbench {
  stats: { total: number; red: number; yellow: number; green: number; overdue: number; dueSoon: number };
  myProjects: {
    id: string;
    projectNo: string;
    name: string;
    customer: string;
    status: string;
    currentGate: null | string;
    health: string;
    progress: number;
  }[];
  upcomingMilestones: { projectId: string; projectNo: string; projectName: string; name: string; planDate: string }[];
  overdue: { projectId: string; projectNo: string; projectName: string; kind: string; label: string; planDate: string }[];
}
export const getMyWorkbench = () => requestClient.get<Workbench>('/pms/my-workbench');
export const recomputeHealth = () =>
  requestClient.post<{ updated: number; red: number; yellow: number; green: number }>(
    '/pms/recompute-health',
    {},
  );

export interface ChangeRequest {
  id: string;
  projectId: string;
  changeType: string;
  title: string;
  description: null | string;
  impact: null | string;
  status: string;
  requestedBy: null | string;
  reviewerId: null | string;
  reviewComment: null | string;
  reviewedAt: null | string;
  createdAt: string;
}
export interface PendingChange extends ChangeRequest {
  projectNo: string;
  projectName: string;
  requesterName: null | string;
}
export const listChanges = (id: string) =>
  requestClient.get<ChangeRequest[]>(`/pms/projects/${id}/changes`);
export const listPendingChanges = () =>
  requestClient.get<PendingChange[]>('/pms/pending-changes');
export const reviewChange = (
  changeId: string,
  body: { decision: 'approved' | 'rejected'; comment?: string },
) => requestClient.post<ChangeRequest>(`/pms/changes/${changeId}/review`, body);

export interface MeetingDecision {
  content: string;
  assignee?: string;
  dueDate?: string;
  done?: boolean;
}
export interface Meeting {
  id: string;
  projectId: string;
  meetingType: string;
  title: string;
  meetingDate: null | string;
  location: null | string;
  hostName: null | string;
  attendees: null | string;
  agenda: null | string;
  decisions: MeetingDecision[];
  notes: null | string;
  createdAt: string;
}
export const MEETING_TYPES = [
  { value: 'kickoff', label: '启动会' },
  { value: 'design_review', label: '设计评审' },
  { value: 'coordination', label: '协调会' },
  { value: 'acceptance', label: '验收会' },
  { value: 'other', label: '临时会议' },
];
export const listMeetings = (id: string) =>
  requestClient.get<Meeting[]>(`/pms/projects/${id}/meetings`);
export const addMeeting = (id: string, body: Record<string, unknown>) =>
  requestClient.post<Meeting>(`/pms/projects/${id}/meetings`, body);
export const updateMeeting = (meetingId: string, body: Record<string, unknown>) =>
  requestClient.put<Meeting>(`/pms/meetings/${meetingId}`, body);
export const removeMeeting = (meetingId: string) => requestClient.delete(`/pms/meetings/${meetingId}`);

export interface Acceptance {
  id: string;
  projectId: string;
  milestoneId: null | string;
  fileId: null | string;
  acceptanceType: string;
  acceptanceDate: null | string;
  conductedBy: null | string;
  kpiMetric: null | string;
  kpiTarget: null | string;
  kpiActual: null | string;
  conclusion: null | string;
  customerConfirmBy: null | string;
  notes: null | string;
  createdAt: string;
}
export const listAcceptances = (id: string) =>
  requestClient.get<Acceptance[]>(`/pms/projects/${id}/acceptances`);
export const addAcceptance = (id: string, body: Record<string, unknown>) =>
  requestClient.post<Acceptance>(`/pms/projects/${id}/acceptances`, body);
export const updateAcceptance = (acceptanceId: string, body: Record<string, unknown>) =>
  requestClient.put<Acceptance>(`/pms/acceptances/${acceptanceId}`, body);
export const removeAcceptance = (acceptanceId: string) =>
  requestClient.delete(`/pms/acceptances/${acceptanceId}`);

export interface ChecklistItem {
  id: string;
  stageId: string;
  itemName: string;
  checkStandard: null | string;
  result: null | string;
  checkedBy: null | string;
  sort: number;
}
export interface DeliveryStage {
  id: string;
  projectId: string;
  stageCode: string;
  name: string;
  status: string;
  assigneeName: null | string;
  planDate: null | string;
  actualDate: null | string;
  customerConfirmType: null | string;
  customerConfirmNote: null | string;
  sort: number;
  checklist: ChecklistItem[];
}
export const listDeliveryStages = (id: string) =>
  requestClient.get<DeliveryStage[]>(`/pms/projects/${id}/delivery-stages`);
export const initDelivery = (id: string) =>
  requestClient.post<DeliveryStage[]>(`/pms/projects/${id}/delivery-stages/init`, {});
export const updateDeliveryStage = (stageId: string, body: Record<string, unknown>) =>
  requestClient.put<DeliveryStage>(`/pms/delivery-stages/${stageId}`, body);
export const addChecklistItem = (stageId: string, body: { itemName: string; checkStandard?: string }) =>
  requestClient.post<ChecklistItem>(`/pms/delivery-stages/${stageId}/checklist`, body);
export const updateChecklistItem = (itemId: string, body: Record<string, unknown>) =>
  requestClient.put<ChecklistItem>(`/pms/checklist-items/${itemId}`, body);
export const removeChecklistItem = (itemId: string) =>
  requestClient.delete(`/pms/checklist-items/${itemId}`);

export interface DesignDocument {
  id: string;
  projectId: string;
  discipline: string;
  docNo: null | string;
  title: string;
  version: string;
  status: string;
  url: null | string;
  owner: null | string;
  notes: null | string;
  createdAt: string;
}
export interface DesignReview {
  id: string;
  projectId: string;
  reviewNo: null | string;
  title: string;
  reviewType: string;
  reviewDate: null | string;
  status: string;
  conclusion: null | string;
  comments: null | string;
  createdAt: string;
}
export const DISCIPLINE_OPTIONS = [
  { value: 'mech', label: '机械' },
  { value: 'elec', label: '电气' },
  { value: 'soft', label: '软件' },
  { value: 'algo', label: '算法' },
  { value: 'test', label: '测试' },
];
export const listDesignDocs = (id: string) =>
  requestClient.get<DesignDocument[]>(`/pms/projects/${id}/design-docs`);
export const addDesignDoc = (id: string, body: Record<string, unknown>) =>
  requestClient.post<DesignDocument>(`/pms/projects/${id}/design-docs`, body);
export const updateDesignDoc = (docId: string, body: Record<string, unknown>) =>
  requestClient.put<DesignDocument>(`/pms/design-docs/${docId}`, body);
export const removeDesignDoc = (docId: string) => requestClient.delete(`/pms/design-docs/${docId}`);
export const listDesignReviews = (id: string) =>
  requestClient.get<DesignReview[]>(`/pms/projects/${id}/design-reviews`);
export const addDesignReview = (id: string, body: Record<string, unknown>) =>
  requestClient.post<DesignReview>(`/pms/projects/${id}/design-reviews`, body);
export const updateDesignReview = (reviewId: string, body: Record<string, unknown>) =>
  requestClient.put<DesignReview>(`/pms/design-reviews/${reviewId}`, body);
export const removeDesignReview = (reviewId: string) =>
  requestClient.delete(`/pms/design-reviews/${reviewId}`);

export interface ConfigItem {
  id: string;
  configId: string;
  subsystem: string;
  deviceContent: string;
  spec: null | string;
  quantity: number;
  unit: null | string;
  param: null | string;
  notes: null | string;
  sort: number;
}
export interface EquipmentConfig {
  id: string;
  projectId: string;
  title: string;
  version: string;
  status: string;
  planDeliveryDate: null | string;
  changeReason: null | string;
  confirmedBy: null | string;
  confirmedAt: null | string;
  notes: null | string;
  createdAt: string;
  items: ConfigItem[];
}
export const SUBSYSTEM_OPTIONS = [
  { value: 'body', label: '马身' },
  { value: 'infeed', label: '上件台' },
  { value: 'chute', label: '格口' },
  { value: 'rcs', label: 'RCS' },
  { value: 'vision', label: '视觉' },
  { value: 'other', label: '其他' },
];
export const listConfigs = (id: string) =>
  requestClient.get<EquipmentConfig[]>(`/pms/projects/${id}/configs`);
export const addConfig = (id: string, body: { title: string; version?: string; planDeliveryDate?: string; notes?: string }) =>
  requestClient.post<EquipmentConfig>(`/pms/projects/${id}/configs`, body);
export const updateConfig = (configId: string, body: Record<string, unknown>) =>
  requestClient.put<EquipmentConfig>(`/pms/configs/${configId}`, body);
export const removeConfig = (configId: string) => requestClient.delete(`/pms/configs/${configId}`);
export const addConfigItem = (
  configId: string,
  body: { subsystem?: string; deviceContent: string; spec?: string; quantity?: number; unit?: string; notes?: string },
) => requestClient.post<ConfigItem>(`/pms/configs/${configId}/items`, body);
export const removeConfigItem = (itemId: string) => requestClient.delete(`/pms/config-items/${itemId}`);

/** 对齐 PMO《现场勘察记录》10 项 + 现场照片（照片为多行图片 URL）。 */
export interface SiteSurvey {
  id: string;
  projectId: string;
  title: string;
  surveyDate: null | string;
  surveyorName: null | string;
  siteAddress: null | string;
  groundFlatness: null | string;
  unloadMethod: null | string;
  dockHeight: null | string;
  entranceSize: null | string;
  clearHeight: null | string;
  powerSupply: null | string;
  powerPoint: null | string;
  customerTools: null | string;
  unloadPathPhotos: null | string;
  unloadAreaPhotos: null | string;
  notes: null | string;
  createdAt: string;
}
export const listSiteSurveys = (id: string) =>
  requestClient.get<SiteSurvey[]>(`/pms/projects/${id}/site-surveys`);
export const addSiteSurvey = (id: string, body: Record<string, unknown>) =>
  requestClient.post<SiteSurvey>(`/pms/projects/${id}/site-surveys`, body);
export const updateSiteSurvey = (surveyId: string, body: Record<string, unknown>) =>
  requestClient.put<SiteSurvey>(`/pms/site-surveys/${surveyId}`, body);
export const removeSiteSurvey = (surveyId: string) =>
  requestClient.delete(`/pms/site-surveys/${surveyId}`);

/** 勘察现场照片：对象走平台文件系统，本记录只存 fileId + 图说明。 */
export interface SiteSurveyPhoto {
  id: string;
  surveyId: string;
  fileId: string;
  caption: null | string;
  sortOrder: number;
  createdAt: string;
}
export const listSurveyPhotos = (surveyId: string) =>
  requestClient.get<SiteSurveyPhoto[]>(`/pms/site-surveys/${surveyId}/photos`);
export const addSurveyPhoto = (surveyId: string, body: { caption?: string; fileId: string; sortOrder?: number }) =>
  requestClient.post<SiteSurveyPhoto>(`/pms/site-surveys/${surveyId}/photos`, body);
export const updateSurveyPhoto = (photoId: string, body: { caption?: string; sortOrder?: number }) =>
  requestClient.put<SiteSurveyPhoto>(`/pms/survey-photos/${photoId}`, body);
export const removeSurveyPhoto = (photoId: string) =>
  requestClient.delete(`/pms/survey-photos/${photoId}`);

export interface Stakeholder {
  id: string;
  projectId: string;
  name: string;
  company: null | string;
  department: null | string;
  stakeholderType: string;
  role: null | string;
  phone: null | string;
  email: null | string;
  wechat: null | string;
  influenceLevel: string;
  notes: null | string;
  createdAt: string;
}
export const listStakeholders = (id: string) =>
  requestClient.get<Stakeholder[]>(`/pms/projects/${id}/stakeholders`);
export const addStakeholder = (
  id: string,
  body: Partial<Omit<Stakeholder, 'id' | 'projectId' | 'createdAt'>> & { name: string },
) => requestClient.post<Stakeholder>(`/pms/projects/${id}/stakeholders`, body);
export const updateStakeholder = (
  stakeholderId: string,
  body: Partial<Omit<Stakeholder, 'id' | 'projectId' | 'createdAt'>>,
) => requestClient.put<Stakeholder>(`/pms/stakeholders/${stakeholderId}`, body);
export const removeStakeholder = (stakeholderId: string) =>
  requestClient.delete(`/pms/stakeholders/${stakeholderId}`);

export interface OpsDiary {
  id: string;
  projectId: string;
  diaryDate: string;
  deviceOnlineRate: null | number;
  throughput: null | number;
  faultCount: number;
  faultMinutes: number;
  manualInterventions: number;
  abnormalDesc: null | string;
  reviewerName: null | string;
  createdAt: string;
}
export const listOpsDiaries = (id: string) =>
  requestClient.get<OpsDiary[]>(`/pms/projects/${id}/ops-diaries`);
export const addOpsDiary = (id: string, body: Record<string, unknown>) =>
  requestClient.post<OpsDiary>(`/pms/projects/${id}/ops-diaries`, body);
export const removeOpsDiary = (diaryId: string) => requestClient.delete(`/pms/ops-diaries/${diaryId}`);

export interface ServiceRecord {
  id: string;
  projectId: string;
  recordType: string;
  title: string;
  description: null | string;
  status: string;
  priority: string;
  warrantyStart: null | string;
  warrantyEnd: null | string;
  assigneeId: null | string;
  assigneeName: null | string;
  source: string;
  createdAt: string;
}
export const listServiceRecords = (id: string) =>
  requestClient.get<ServiceRecord[]>(`/pms/projects/${id}/service-records`);
export const addServiceRecord = (
  id: string,
  body: { title: string; description?: string; priority?: string; assigneeName?: string },
) => requestClient.post<ServiceRecord>(`/pms/projects/${id}/service-records`, body);
export const updateServiceRecord = (
  recordId: string,
  body: Partial<{ title: string; description: string; status: string; priority: string; assigneeName: string; warrantyEnd: string }>,
) => requestClient.put<ServiceRecord>(`/pms/service-records/${recordId}`, body);
export const removeServiceRecord = (recordId: string) =>
  requestClient.delete(`/pms/service-records/${recordId}`);
export const addChange = (
  id: string,
  body: { changeType?: string; title: string; description?: string; impact?: string },
) => requestClient.post<ChangeRequest>(`/pms/projects/${id}/changes`, body);
export const updateChange = (
  changeId: string,
  body: Partial<{ title: string; changeType: string; description: string; impact: string; status: string }>,
) => requestClient.put<ChangeRequest>(`/pms/changes/${changeId}`, body);
export const removeChange = (changeId: string) =>
  requestClient.delete(`/pms/changes/${changeId}`);

export interface ProjectRisk {
  id: string;
  projectId: string;
  title: string;
  category: string;
  level: string;
  impact: null | string;
  mitigation: null | string;
  status: string;
  owner: null | string;
  createdAt: string;
}
export const listRisks = (id: string) =>
  requestClient.get<ProjectRisk[]>(`/pms/projects/${id}/risks`);
export const addRisk = (
  id: string,
  body: { title: string; category?: string; level?: string; impact?: string; mitigation?: string; owner?: string },
) => requestClient.post<ProjectRisk>(`/pms/projects/${id}/risks`, body);
export const updateRisk = (
  riskId: string,
  body: Partial<{ title: string; category: string; level: string; impact: string; mitigation: string; status: string; owner: string }>,
) => requestClient.put<ProjectRisk>(`/pms/risks/${riskId}`, body);
export const removeRisk = (riskId: string) =>
  requestClient.delete(`/pms/risks/${riskId}`);

export interface ProjectDocument {
  id: string;
  projectId: string;
  name: string;
  docType: string;
  stage: null | string;
  docNo: null | string;
  url: null | string;
  fileId: null | string;
  version: null | string;
  remark: null | string;
  uploadedBy: null | string;
  confidentiality: string;
  source: string;
  milestoneId: null | string;
  versionNo: number;
  status: string;
  createdAt: string;
}
/** PMO 文档库 9 阶段目录（【TG0XX】模板）。 */
export const DOC_STAGES = [
  { value: 'bidding', label: '（1）商务招投标' },
  { value: 'contract', label: '（2）合同&方案' },
  { value: 'design', label: '（3）设计&采购' },
  { value: 'qc', label: '（4）质检&库管' },
  { value: 'assembly', label: '（5）组装&测试' },
  { value: 'packing', label: '（6）包装&运输' },
  { value: 'delivery', label: '（7）现场交付' },
  { value: 'aftersales', label: '（8）售后服务' },
  { value: 'meeting', label: '（9）会议记录' },
];
export const listDocuments = (id: string) =>
  requestClient.get<ProjectDocument[]>(`/pms/projects/${id}/documents`);
export const addDocument = (
  id: string,
  body: { name: string; docType?: string; stage?: string; docNo?: string; url?: string; fileId?: string; version?: string; remark?: string; source?: string; milestoneId?: string },
) => requestClient.post<ProjectDocument>(`/pms/projects/${id}/documents`, body);
export const removeDocument = (docId: string) =>
  requestClient.delete(`/pms/documents/${docId}`);
/** 升/降文档密级（PMO/领导）。level: project|pm_pmo|leader_pmo。 */
export const setDocConfidentiality = (docId: string, level: string) =>
  requestClient.put(`/pms/documents/${docId}/confidentiality`, { level });
/** 上传受控文档新版本(旧版压为历史)。 */
export const addDocVersion = (docId: string, body: { fileId: string; name?: string }) =>
  requestClient.post<ProjectDocument>(`/pms/documents/${docId}/versions`, body);
/** 某应交件的版本历史(版本号倒序)。 */
export const listDocVersions = (projectId: string, stage: string, docNo: string) =>
  requestClient.get<ProjectDocument[]>(`/pms/projects/${projectId}/doc-versions`, {
    params: { stage, docNo },
  });

/** 统一文档读视图行（分散过程文档归一）。kind: file|form；source: document|survey|acceptance|design|milestone|fieldwork。 */
export interface VProjectDoc {
  sourceId: string;
  projectId: string;
  name: string;
  stage: null | string;
  docNo: null | string;
  fileId: null | string;
  kind: string;
  source: string;
  milestoneId: null | string;
  confidentiality: string;
  versionNo: number;
  status: string;
  uploadedBy: null | string;
  createdAt: string;
}
/** 登记簿一个应交清单槽位（目录条目 + 已匹配的当前文档）。 */
export interface DocRegistrySlot {
  stage: string;
  docNo: null | string;
  name: string;
  required: boolean;
  isControlled: boolean;
  defaultConfidentiality: string;
  templateFileId: null | string;
  current: null | VProjectDoc;
}
export interface DocRegistry {
  projectId: string;
  slots: DocRegistrySlot[];
  extras: VProjectDoc[];
  requiredTotal: number;
  requiredFilled: number;
  completeness: number;
}
/** 项目文档登记簿：应交清单(已传/缺失)+完整度+其它工作文件。 */
export const listDocRegistry = (id: string) =>
  requestClient.get<DocRegistry>(`/pms/projects/${id}/registry`);

/** 文档总览矩阵：在建项目 × 9 阶段已归档文档数（领导/PMO 只读）。 */
export interface DocOverviewRow {
  projectId: string;
  projectNo: null | string;
  name: string;
  customer: null | string;
  region: null | string;
  progress: number;
  stages: Record<string, number>;
  total: number;
  covered: number;
}
export const getDocOverview = () =>
  requestClient.get<DocOverviewRow[]>('/pms/doc-overview');

/** 应交清单目录 / 标准模板库（全局，跨项目共用）。fileId 可空：纯清单项无空白模板。 */
export interface DocTemplate {
  id: string;
  stage: string;
  docNo: null | string;
  name: string;
  fileId: null | string;
  required: boolean;
  defaultConfidentiality: string;
  isControlled: boolean;
  sort: number;
  createdAt: string;
}
export const listDocTemplates = () =>
  requestClient.get<DocTemplate[]>('/pms/doc-templates');
export const addDocTemplate = (body: {
  stage: string;
  name: string;
  fileId?: string;
  docNo?: string;
  sort?: number;
  required?: boolean;
  defaultConfidentiality?: string;
  isControlled?: boolean;
}) => requestClient.post<DocTemplate>('/pms/doc-templates', body);
export const updateDocCatalogItem = (
  tid: string,
  body: {
    name?: string;
    docNo?: string;
    required?: boolean;
    defaultConfidentiality?: string;
    isControlled?: boolean;
    sort?: number;
    fileId?: string;
  },
) => requestClient.put<DocTemplate>(`/pms/doc-templates/${tid}`, body);
export const removeDocTemplate = (tid: string) =>
  requestClient.delete(`/pms/doc-templates/${tid}`);

/** PMO/领导：全项目文档完整度矩阵（项目×9阶段，必交清单为分母）。 */
export interface DocCompletenessRow {
  projectId: string;
  projectNo: null | string;
  name: string;
  customer: null | string;
  stages: Record<string, { required: number; filled: number }>;
  requiredTotal: number;
  requiredFilled: number;
  completeness: number;
}
export const getDocCompletenessMatrix = () =>
  requestClient.get<DocCompletenessRow[]>('/pms/doc-completeness');

export const getProject = (id: string) =>
  requestClient.get<ProjectDetail>(`/pms/projects/${id}`);

export const createProject = (body: {
  acceptanceNodes?: string[];
  contractAmount?: number;
  customer: string;
  description?: string;
  managerId?: string;
  managerName?: string;
  name: string;
  planEnd?: string;
  planStart?: string;
  elecDebugEngineer?: string;
  elecInstallEngineer?: string;
  mechInstallEngineer?: string;
  priority?: string;
  projectNo?: string;
  projectType?: string;
  siteAddress?: string;
}) => requestClient.post<Project>('/pms/projects', body);
export const deleteProject = (id: string) =>
  requestClient.delete<{ removed: boolean }>(`/pms/projects/${id}`);

export const updateProject = (
  id: string,
  body: Partial<{
    acceptanceNodes: string[];
    contractAmount: number;
    deliveryBudget: number;
    deliveryCost: number;
    customer: string;
    description: string;
    elecDebugEngineer: string;
    elecInstallEngineer: string;
    health: string;
    mechInstallEngineer: string;
    name: string;
    planEnd: string;
    planStart: string;
    priority: string;
    progress: number;
    projectType: string;
    siteAddress: string;
  }>,
) => requestClient.put<Project>(`/pms/projects/${id}`, body);

export const advanceStage = (id: string, status: ProjectStatus) =>
  requestClient.post<Project>(`/pms/projects/${id}/advance`, { status });

export interface ManagerLog {
  oldManagerName: null | string;
  newManagerName: null | string;
  changedByName: null | string;
  changedAt: string;
}
/** 指派/变更项目经理（PMO）。 */
export const assignManager = (id: string, managerId: string) =>
  requestClient.post<Project>(`/pms/projects/${id}/assign-manager`, { managerId });
export const listManagerLog = (id: string) =>
  requestClient.get<ManagerLog[]>(`/pms/projects/${id}/manager-log`);

export interface Approval {
  id: string;
  projectId: string;
  objectType: 'closure' | 'milestone_plan';
  status: 'approved' | 'pending' | 'rejected';
  submittedBy: string;
  submittedByName: null | string;
  submittedAt: string;
  approverId: null | string;
  approverName: null | string;
  comment: null | string;
  decidedAt: null | string;
}
export interface ClosureCheck {
  finalAcceptance: boolean;
  paymentCleared: boolean;
  archived: boolean;
  ready: boolean;
}
export const checkClosure = (id: string) =>
  requestClient.get<ClosureCheck>(`/pms/projects/${id}/closure-check`);
export const listApprovals = (id: string) =>
  requestClient.get<Approval[]>(`/pms/projects/${id}/approvals`);
export const submitForApproval = (id: string, objectType: 'closure' | 'milestone_plan') =>
  requestClient.post<Approval>(`/pms/projects/${id}/submit-approval`, { objectType });
export const decideApproval = (approvalId: string, approved: boolean, comment?: string) =>
  requestClient.post<Approval>(`/pms/approvals/${approvalId}/decide`, { approved, comment });
export const closeProject = (id: string) =>
  requestClient.post<Project>(`/pms/projects/${id}/close`, {});

export const addMember = (
  id: string,
  body: { projectRole?: string; userId: string; userName?: string },
) => requestClient.post<ProjectMember>(`/pms/projects/${id}/members`, body);

export const removeMember = (id: string, userId: string) =>
  requestClient.delete(`/pms/projects/${id}/members/${userId}`);

export const reviewGate = (
  id: string,
  body: { comment?: string; decision: 'passed' | 'rejected'; gate: string },
) => requestClient.post<StageGate>(`/pms/projects/${id}/gates`, body);

export type WbsStatus = 'completed' | 'delayed' | 'in_progress' | 'not_started';
export interface WbsTask {
  id: string;
  projectId: string;
  parentId: null | string;
  wbsCode: null | string;
  name: string;
  status: WbsStatus;
  progress: number;
  plannedStart: null | string;
  plannedEnd: null | string;
  assigneeId: null | string;
  assigneeName: null | string;
  sort: number;
  createdAt: string;
  children?: WbsTask[];
}

export const listWbs = (id: string) =>
  requestClient.get<WbsTask[]>(`/pms/projects/${id}/wbs`);

export const addWbsTask = (
  id: string,
  body: {
    name: string;
    parentId?: string;
    plannedStart?: string;
    plannedEnd?: string;
    assigneeId?: string;
    assigneeName?: string;
  },
) => requestClient.post<WbsTask>(`/pms/projects/${id}/wbs`, body);

export const updateWbsTask = (
  taskId: string,
  body: Partial<{
    name: string;
    status: WbsStatus;
    progress: number;
    plannedStart: string;
    plannedEnd: string;
    assigneeId: string;
    assigneeName: string;
  }>,
) => requestClient.put<WbsTask>(`/pms/wbs/${taskId}`, body);

export const removeWbsTask = (taskId: string) =>
  requestClient.delete(`/pms/wbs/${taskId}`);

export type MilestoneStatus = 'achieved' | 'overdue' | 'pending' | 'skipped';
export interface Milestone {
  id: string;
  projectId: string;
  milestoneType: string;
  name: string;
  ownerId: null | string;
  ownerName: null | string;
  planStart: null | string;
  planDate: null | string;
  actualDate: null | string;
  status: MilestoneStatus;
  sort: number;
  reviewStatus: null | string;
  reviewComment: null | string;
  submittedBy: null | string;
  submittedAt: null | string;
  reviewedBy: null | string;
  reviewedAt: null | string;
}

/** PMO《项目管理计划》12 标准里程碑：工程设计→采购备货→工厂生产→包装运输→现场安装→单机调试→系统调试→业务自测→客户验证→试运行→初验→终验。 */
export const MILESTONE_TYPES = [
  { value: 'engineering_design', label: '工程设计' },
  { value: 'procurement', label: '采购备货' },
  { value: 'production', label: '工厂生产' },
  { value: 'packing_shipping', label: '包装运输' },
  { value: 'site_install', label: '现场安装' },
  { value: 'unit_debug', label: '单机调试' },
  { value: 'system_debug', label: '系统调试' },
  { value: 'self_test', label: '业务自测' },
  { value: 'customer_verify', label: '客户验证' },
  { value: 'trial_run', label: '试运行' },
  { value: 'preliminary_acceptance', label: '初验' },
  { value: 'final_acceptance', label: '终验' },
];

export const listMilestones = (id: string) =>
  requestClient.get<Milestone[]>(`/pms/projects/${id}/milestones`);

export const addMilestone = (
  id: string,
  body: { milestoneType: string; name: string; ownerName?: string; planStart?: string; planDate?: string; sort?: number },
) => requestClient.post<Milestone>(`/pms/projects/${id}/milestones`, body);

export const updateMilestone = (
  mid: string,
  body: Partial<{
    name: string;
    ownerName: string;
    planStart: string;
    planDate: string;
    actualDate: string;
    status: MilestoneStatus;
  }>,
) => requestClient.put<Milestone>(`/pms/milestones/${mid}`, body);

export const removeMilestone = (mid: string) =>
  requestClient.delete(`/pms/milestones/${mid}`);

// ── 里程碑达成审核流 ──
export interface MilestoneDoc {
  id: string;
  milestoneId: string;
  fileId: string;
  fileName: null | string;
  uploadedBy: null | string;
  uploadedAt: string;
}
/** PM 送审里程碑达成（进入 PMO 审核，不直接达成）。 */
export const submitMilestoneReview = (mid: string, body: { actualDate?: string }) =>
  requestClient.post<Milestone>(`/pms/milestones/${mid}/submit-review`, body);
/** PMO 审核里程碑：approved=true 通过（即达成）/ false 打回（带意见）。 */
export const reviewMilestone = (mid: string, body: { approved: boolean; comment?: string }) =>
  requestClient.post<Milestone>(`/pms/milestones/${mid}/review`, body);
export const listMilestoneDocs = (mid: string) =>
  requestClient.get<MilestoneDoc[]>(`/pms/milestones/${mid}/docs`);
export const addMilestoneDoc = (mid: string, body: { fileId: string; fileName?: string }) =>
  requestClient.post<MilestoneDoc>(`/pms/milestones/${mid}/docs`, body);
export const removeMilestoneDoc = (docId: string) =>
  requestClient.delete(`/pms/milestone-docs/${docId}`);

// ── PMO 项目监控台 ──
export interface MonitorMilestone {
  id: string;
  milestoneType: string;
  name: string;
  status: MilestoneStatus;
  reviewStatus: null | string;
  sort: number;
}
export interface MonitorMatrixRow {
  projectId: string;
  projectNo: null | string;
  name: string;
  customer: null | string;
  milestones: MonitorMilestone[];
}
export interface PendingReview {
  milestoneId: string;
  milestoneType: string;
  milestoneName: string;
  projectId: string;
  projectNo: null | string;
  projectName: string;
  submittedBy: null | string;
  submittedByName: null | string;
  submittedAt: null | string;
  docCount: number;
}
export const getMonitorMatrix = () =>
  requestClient.get<MonitorMatrixRow[]>(`/pms/monitor/matrix`);
export const listPendingReviews = () =>
  requestClient.get<PendingReview[]>(`/pms/monitor/pending-reviews`);

// ── 现场安装三台账（PM 现场录入） ──
export interface SiteReceiving {
  id: string;
  projectId: string;
  receivedDate: null | string;
  fileId: null | string;
  description: null | string;
  createdBy: null | string;
  createdAt: string;
}
export interface SiteInspection {
  id: string;
  projectId: string;
  inspectedAt: null | string;
  fileId: null | string;
  description: null | string;
  createdBy: null | string;
  createdAt: string;
}
export interface SiteLabor {
  id: string;
  projectId: string;
  workDate: string;
  headcount: number;
  workHours: null | number;
  fileId: null | string;
  description: null | string;
  createdBy: null | string;
  createdAt: string;
}
export const listSiteReceiving = (id: string) =>
  requestClient.get<SiteReceiving[]>(`/pms/projects/${id}/site-receiving`);
export const addSiteReceiving = (id: string, body: { receivedDate?: string; fileId?: string; description?: string }) =>
  requestClient.post<SiteReceiving>(`/pms/projects/${id}/site-receiving`, body);
export const updateSiteReceiving = (rid: string, body: Partial<{ receivedDate: string; fileId: string; description: string }>) =>
  requestClient.put<SiteReceiving>(`/pms/site-receiving/${rid}`, body);
export const removeSiteReceiving = (rid: string) =>
  requestClient.delete(`/pms/site-receiving/${rid}`);
export const listSiteInspection = (id: string) =>
  requestClient.get<SiteInspection[]>(`/pms/projects/${id}/site-inspection`);
export const addSiteInspection = (id: string, body: { inspectedAt?: string; fileId?: string; description?: string }) =>
  requestClient.post<SiteInspection>(`/pms/projects/${id}/site-inspection`, body);
export const updateSiteInspection = (iid: string, body: Partial<{ inspectedAt: string; fileId: string; description: string }>) =>
  requestClient.put<SiteInspection>(`/pms/site-inspection/${iid}`, body);
export const removeSiteInspection = (iid: string) =>
  requestClient.delete(`/pms/site-inspection/${iid}`);
export const listSiteLabor = (id: string) =>
  requestClient.get<SiteLabor[]>(`/pms/projects/${id}/site-labor`);
export const addSiteLabor = (id: string, body: { workDate: string; headcount: number; workHours?: number; fileId?: string; description?: string }) =>
  requestClient.post<SiteLabor>(`/pms/projects/${id}/site-labor`, body);
export const updateSiteLabor = (lid: string, body: Partial<{ workDate: string; headcount: number; workHours: number; fileId: string; description: string }>) =>
  requestClient.put<SiteLabor>(`/pms/site-labor/${lid}`, body);
export const removeSiteLabor = (lid: string) =>
  requestClient.delete(`/pms/site-labor/${lid}`);

export type ReceivableStatus = 'invoiced' | 'pending' | 'received';
export interface Receivable {
  id: string;
  projectId: string;
  milestoneId: null | string;
  name: string;
  planAmount: number;
  actualAmount: null | number;
  planDate: null | string;
  actualDate: null | string;
  status: ReceivableStatus;
  sort: number;
}

export const listReceivables = (id: string) =>
  requestClient.get<Receivable[]>(`/pms/projects/${id}/receivables`);

export const addReceivable = (
  id: string,
  body: { name: string; planAmount?: number; percent?: number; milestoneId?: string; planDate?: string; sort?: number },
) => requestClient.post<Receivable>(`/pms/projects/${id}/receivables`, body);

export const updateReceivable = (
  rid: string,
  body: Partial<{
    name: string;
    planAmount: number;
    actualAmount: number;
    planDate: string;
    actualDate: string;
    status: ReceivableStatus;
  }>,
) => requestClient.put<Receivable>(`/pms/receivables/${rid}`, body);

export const removeReceivable = (rid: string) =>
  requestClient.delete(`/pms/receivables/${rid}`);

export type TemplateItemKind = 'milestone' | 'receivable' | 'wbs';
export interface TemplateItem {
  id: string;
  templateId: string;
  kind: TemplateItemKind;
  name: string;
  refType: null | string;
  offsetDays: null | number;
  percent: null | number;
  sort: number;
}
export interface ProjectTemplate {
  id: string;
  name: string;
  projectType: null | string;
  description: null | string;
  builtin: boolean;
  createdAt: string;
}
export interface TemplateDetail extends ProjectTemplate {
  items: TemplateItem[];
}

export const listTemplates = () =>
  requestClient.get<ProjectTemplate[]>('/pms/templates');
export const getTemplate = (id: string) =>
  requestClient.get<TemplateDetail>(`/pms/templates/${id}`);
export const createTemplate = (body: {
  name: string;
  projectType?: string;
  description?: string;
}) => requestClient.post<ProjectTemplate>('/pms/templates', body);
export const deleteTemplate = (id: string) =>
  requestClient.delete(`/pms/templates/${id}`);
export const addTemplateItem = (
  id: string,
  body: {
    kind: TemplateItemKind;
    name: string;
    refType?: string;
    offsetDays?: number;
    percent?: number;
    sort?: number;
  },
) => requestClient.post<TemplateItem>(`/pms/templates/${id}/items`, body);
export const removeTemplateItem = (itemId: string) =>
  requestClient.delete(`/pms/template-items/${itemId}`);
export const applyTemplate = (projectId: string, templateId: string) =>
  requestClient.post<{ wbs: number; milestones: number; receivables: number }>(
    `/pms/projects/${projectId}/apply-template`,
    { templateId },
  );

export interface ProjectCost {
  id: string;
  projectId: string;
  category: string;
  name: string;
  budgetAmount: number;
  actualAmount: number;
  occurredDate: null | string;
  remark: null | string;
}
export interface Timesheet {
  id: string;
  projectId: string;
  userId: null | string;
  userName: string;
  workDate: null | string;
  hours: number;
  rate: number;
  laborCost: number;
  remark: null | string;
}
export interface ProjectPnl {
  contractAmount: number;
  totalBudget: number;
  totalActual: number;
  laborCost: number;
  totalCost: number;
  profit: number;
  margin: number;
  byCategory: { category: string; budget: number; actual: number }[];
}

export const COST_CATEGORIES = [
  { value: 'procurement', label: '采购' },
  { value: 'logistics', label: '物流' },
  { value: 'labor', label: '人工' },
  { value: 'travel', label: '差旅' },
  { value: 'outsourcing', label: '外包' },
  { value: 'other', label: '其他' },
];

export const getProjectPnl = (id: string) =>
  requestClient.get<ProjectPnl>(`/pms/projects/${id}/pnl`);
export const listCosts = (id: string) =>
  requestClient.get<ProjectCost[]>(`/pms/projects/${id}/costs`);
export const addCost = (
  id: string,
  body: {
    category?: string;
    name: string;
    budgetAmount?: number;
    actualAmount?: number;
    occurredDate?: string;
    remark?: string;
  },
) => requestClient.post<ProjectCost>(`/pms/projects/${id}/costs`, body);
export const updateCost = (
  costId: string,
  body: Partial<{
    category: string;
    name: string;
    budgetAmount: number;
    actualAmount: number;
    occurredDate: string;
    remark: string;
  }>,
) => requestClient.put<ProjectCost>(`/pms/costs/${costId}`, body);
export const removeCost = (costId: string) =>
  requestClient.delete(`/pms/costs/${costId}`);
export const listTimesheets = (id: string) =>
  requestClient.get<Timesheet[]>(`/pms/projects/${id}/timesheets`);
export const addTimesheet = (
  id: string,
  body: { userId?: string; userName: string; hours: number; rate: number; workDate?: string; remark?: string },
) => requestClient.post<Timesheet>(`/pms/projects/${id}/timesheets`, body);
export const removeTimesheet = (tsId: string) =>
  requestClient.delete(`/pms/timesheets/${tsId}`);

// ---- 文件上传辅助（复用平台 /api/files 服务） ----
/** 步骤1：申请预签名 PUT URL，返回 objectId 和 uploadUrl（有效 15 分钟）。 */
export const presignDocUpload = (body: { filename: string; contentType?: string; size?: number }) =>
  requestClient.post<{ id: string; objectKey: string; uploadUrl: string; expiresIn: number }>(
    '/files/presign',
    body,
  );
/** 步骤2：客户端直传 SeaweedFS 完成后，通知平台标记完成，返回内部 objectKey 用于存入文档 url 字段。 */
export const completeDocUpload = (objectId: string) =>
  requestClient.post(`/files/${objectId}/complete`, {});
/** 获取文档下载链接（有效 15 分钟）。 */
export const getDocDownloadUrl = (objectId: string) =>
  requestClient.get<{ url: string }>(`/files/${objectId}/download`);

export interface DesignSubmissionFile {
  id: string;
  submissionId: string;
  fileId: string;
  fileName: string;
  format: string | null;
  size: number | null;
  visibility: string;
  uploadedBy: string | null;
  uploadedAt: string;
}

export interface DesignSubmission {
  id: string;
  projectId: string;
  version: number;
  status: 'draft' | 'submitted' | 'withdrawn';
  ownerId: string | null;
  ownerName: string | null;
  configId: string | null;
  submittedBy: string | null;
  submittedAt: string | null;
  withdrawnBy: string | null;
  withdrawnAt: string | null;
  createdAt: string;
  files: DesignSubmissionFile[];
  config: EquipmentConfig | null;
}

export interface DesignTodo {
  projectId: string;
  projectNo: string;
  projectName: string;
  status: 'todo' | 'draft';
}

export const getDesign = (id: string) =>
  requestClient.get<{ draft: DesignSubmission | null; published: DesignSubmission | null }>(`/pms/projects/${id}/design`);
export const listDesignVersions = (id: string) =>
  requestClient.get<DesignSubmission[]>(`/pms/projects/${id}/design/versions`);
export const ensureDesignDraft = (id: string) =>
  requestClient.post<DesignSubmission>(`/pms/projects/${id}/design/draft`, {});
export const listMyDesignTodos = () =>
  requestClient.get<DesignTodo[]>(`/pms/design/my-todos`);
export const addDesignFile = (
  sid: string,
  body: { fileId: string; fileName: string; format?: string; size?: number; visibility?: string },
) => requestClient.post<DesignSubmissionFile>(`/pms/design/${sid}/files`, body);
export const removeDesignFile = (fid: string) =>
  requestClient.delete(`/pms/design/files/${fid}`);
export const addDesignConfigItem = (
  sid: string,
  body: { subsystem?: string; deviceContent: string; spec?: string; quantity?: number; unit?: string; param?: string; notes?: string },
) => requestClient.post<ConfigItem>(`/pms/design/${sid}/config-items`, body);
export const removeDesignConfigItem = (itemId: string) =>
  requestClient.delete(`/pms/design/config-items/${itemId}`);
export const setDesignConfigItems = (
  sid: string,
  items: { subsystem?: string; deviceContent: string; spec?: string; quantity?: number; unit?: string; param?: string; notes?: string }[],
) => requestClient.put<ConfigItem[]>(`/pms/design/${sid}/config-items`, { items });
export const submitDesign = (sid: string) =>
  requestClient.post<DesignSubmission>(`/pms/design/${sid}/submit`, {});
export const withdrawDesign = (sid: string) =>
  requestClient.post<DesignSubmission>(`/pms/design/${sid}/withdraw`, {});

// ── 方案配置模板（跨项目复用） ──
export interface ConfigTemplateItem {
  id: string;
  templateId: string;
  subsystem: string | null;
  deviceContent: string | null;
  spec: string | null;
  param: string | null;
  notes: string | null;
  sort: number;
}
export interface ConfigTemplate {
  id: string;
  name: string;
  category: string | null;
  description: string | null;
  createdBy: string | null;
  createdAt: string;
  itemCount: number;
  items?: ConfigTemplateItem[];
}

export const listConfigTemplates = () =>
  requestClient.get<ConfigTemplate[]>('/pms/design/templates');
export const getConfigTemplate = (tid: string) =>
  requestClient.get<ConfigTemplate>(`/pms/design/templates/${tid}`);
export const createConfigTemplate = (body: {
  name: string;
  category?: string;
  description?: string;
  items?: { subsystem?: string; deviceContent?: string; spec?: string; param?: string; notes?: string }[];
}) => requestClient.post<ConfigTemplate>('/pms/design/templates', body);
export const updateConfigTemplate = (
  tid: string,
  body: {
    name?: string;
    category?: string;
    description?: string;
    items?: { subsystem?: string; deviceContent?: string; spec?: string; param?: string; notes?: string }[];
  },
) => requestClient.put<ConfigTemplate>(`/pms/design/templates/${tid}`, body);
export const removeConfigTemplate = (tid: string) =>
  requestClient.delete<{ removed: boolean }>(`/pms/design/templates/${tid}`);
export const saveDesignAsTemplate = (
  sid: string,
  body: { name: string; category?: string; description?: string },
) => requestClient.post<ConfigTemplate>(`/pms/design/${sid}/save-as-template`, body);
export const applyTemplateToDesign = (sid: string, templateId: string) =>
  requestClient.post<ConfigItem[]>(`/pms/design/${sid}/apply-template`, { templateId });
