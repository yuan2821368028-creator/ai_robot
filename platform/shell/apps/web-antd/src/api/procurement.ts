/**
 * 采购协同（procurement）业务接口。经 BFF 模块宿主挂载于 /api/procurement/*。
 * requestClient 自动解包 {code,data,message} 信封并返回 data。
 */
import { requestClient } from '#/api/request';

// ── 看板 ──────────────────────────────────────────────────────────────────
export interface ProcurementDashboard {
  projects: number;
  orders: number;
  ordersImported: number;
  ordersAssigned: number;
  ordersConfirmed: number;
  pendingTasks: number;
  activeBatches: number;
  abnormalBatches: number;
  contracts: number;
  activeSuppliers: number;
}

export const getDashboard = () =>
  requestClient.get<ProcurementDashboard>('/procurement/dashboard');

// ── 业务审计 ──────────────────────────────────────────────────────────────
export interface BusinessAudit {
  id: string;
  actionName: string;
  targetType: string;
  targetId: null | string;
  targetNo: null | string;
  detail: null | string;
  createdBy: string;
  createdAt: string;
}

export const listAudits = (params?: {
  targetType?: string;
  targetId?: string;
  actionName?: string;
  keyword?: string;
  limit?: number;
}) => requestClient.get<BusinessAudit[]>('/procurement/audits', { params });

// ── 供应商 ────────────────────────────────────────────────────────────────
export interface Supplier {
  id: string;
  supplierNo: string;
  supplierName: string;
  contactName: null | string;
  contactPhone: null | string;
  bindUserId: null | string;
  whitelistStatus: string; // '1' 启用 / '0' 停用
  remark: null | string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export const listSuppliers = (params?: { keyword?: string; whitelistStatus?: string }) =>
  requestClient.get<Supplier[]>('/procurement/suppliers', { params });
export const getSupplier = (id: string) =>
  requestClient.get<Supplier>(`/procurement/suppliers/${id}`);
export const createSupplier = (data: {
  supplierName: string;
  contactName?: string;
  contactPhone?: string;
  whitelistStatus?: string;
  remark?: string;
}) => requestClient.post<Supplier>('/procurement/suppliers', data);
export const updateSupplier = (
  id: string,
  data: Partial<{
    supplierName: string;
    contactName: string;
    contactPhone: string;
    whitelistStatus: string;
    remark: string;
  }>,
) => requestClient.put<Supplier>(`/procurement/suppliers/${id}`, data);
export const updateSupplierWhitelist = (id: string, whitelistStatus: string) =>
  requestClient.put<Supplier>(`/procurement/suppliers/${id}/status`, { whitelistStatus });
export const resetSupplierPassword = (id: string) =>
  requestClient.post(`/procurement/suppliers/${id}/reset-password`);
export const replaceSupplier = (
  id: string,
  data: { targetSupplierId: string; disableSource?: boolean },
) => requestClient.post(`/procurement/suppliers/${id}/replace`, data);
export const deleteSupplier = (id: string) =>
  requestClient.delete(`/procurement/suppliers/${id}`);

// ── 交货地址 ──────────────────────────────────────────────────────────────
export interface DeliveryAddress {
  id: string;
  label: string;
  contactName: null | string;
  contactPhone: null | string;
  address: string;
  isDefault: boolean;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export const listDeliveryAddresses = (params?: { keyword?: string }) =>
  requestClient.get<DeliveryAddress[]>('/procurement/delivery-addresses', { params });
export const getDeliveryAddress = (id: string) =>
  requestClient.get<DeliveryAddress>(`/procurement/delivery-addresses/${id}`);
export const createDeliveryAddress = (data: {
  label: string;
  address: string;
  contactName?: string;
  contactPhone?: string;
  isDefault?: boolean;
}) => requestClient.post<DeliveryAddress>('/procurement/delivery-addresses', data);
export const updateDeliveryAddress = (
  id: string,
  data: Partial<{
    label: string;
    address: string;
    contactName: string;
    contactPhone: string;
    isDefault: boolean;
  }>,
) => requestClient.put<DeliveryAddress>(`/procurement/delivery-addresses/${id}`, data);
export const deleteDeliveryAddress = (id: string) =>
  requestClient.delete(`/procurement/delivery-addresses/${id}`);
export const setDefaultDeliveryAddress = (id: string) =>
  requestClient.post<DeliveryAddress>(`/procurement/delivery-addresses/${id}/set-default`);

// ── 采购项目 ──────────────────────────────────────────────────────────────
export interface Project {
  id: string;
  projectNo: string;
  projectName: string;
  projectManagerId: null | string;
  projectManagerName: null | string;
  ownerId: null | string;
  ownerName: null | string;
  purchaseLeadId: null | string;
  purchaseLeadName: null | string;
  startDate: null | string;
  endDate: null | string;
  status: string; // 中文，默认 '进行中'
  visibilityScope: string; // 默认 '内部核心人员'
  budgetAmount: number;
  remark: null | string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProjectInput {
  projectName: string;
  projectManagerId?: string;
  projectManagerName?: string;
  ownerId?: string;
  ownerName?: string;
  purchaseLeadId?: string;
  purchaseLeadName?: string;
  startDate?: string;
  endDate?: string;
  status?: string;
  visibilityScope?: string;
  budgetAmount?: number;
  remark?: string;
}

export const listProjects = (params?: { keyword?: string; status?: string }) =>
  requestClient.get<Project[]>('/procurement/projects', { params });
export const getProject = (id: string) =>
  requestClient.get<Project>(`/procurement/projects/${id}`);
export const createProject = (data: ProjectInput & { projectNo: string }) =>
  requestClient.post<Project>('/procurement/projects', data);
export const updateProject = (id: string, data: Partial<ProjectInput>) =>
  requestClient.put<Project>(`/procurement/projects/${id}`, data);
export const deleteProject = (id: string) =>
  requestClient.delete(`/procurement/projects/${id}`);
export const exportProjects = (params?: { keyword?: string; status?: string }) =>
  requestClient.get<Project[]>('/procurement/projects-export', { params });

// ── 采购订单（头 + 行） ─────────────────────────────────────────────────────
export interface PurchaseOrderItem {
  id: string;
  orderId: string;
  rowNo: null | number;
  materialCode: null | string;
  materialName: null | string;
  model: null | string;
  quantity: number;
  unit: null | string;
  taxPrice: null | number;
  taxAmount: null | number;
  itemProjectName: null | string;
  remark: null | string;
}
export interface PresetBatch {
  batchId?: null | string;
  batchNo?: null | string;
  batchName: string;
  requiredDate: string;
  deliveryDate?: string;
  setCount: null | number;
  note?: null | string;
  status: string; // 待供应商接收 ...
}
export interface PurchaseOrder {
  id: string;
  orderNo: string;
  customerOrderNo: null | string;
  orderName: null | string;
  projectId: string;
  projectNo: null | string;
  projectName: null | string;
  supplierId: null | string;
  supplierNo: null | string;
  supplierName: null | string;
  ourBuyer: null | string;
  supplierOwner: null | string;
  orderDate: null | string;
  deliveryDate: null | string;
  deliveryAddress: null | string;
  deliveryAddressId: null | string;
  sourceFile: null | string;
  sourceDocumentFileName: null | string;
  sourceDocumentPreviewHtml: null | string;
  sourceDocumentAvailable: boolean;
  sourceDocumentPreviewPdfAvailable: boolean;
  sourceDocumentPreviewPdfGeneratedAt: null | string;
  presetBatchMode: null | string; // whole | split
  presetBatchRequiredDate: null | string;
  presetBatchQuantity: number;
  presetBatchReason: null | string;
  presetBatches: PresetBatch[];
  presetBatchCount: number;
  presetBatchStatus: null | string;
  importedAt: null | string;
  templateVersion: null | string;
  parseStatus: string; // 待发送 | 待确认 | 已确认 | 已撤回 ...
  remark: null | string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  lineCount?: number;
  totalAmount?: number; // Σ tax_amount（仅列表）
}
export interface PurchaseOrderDetail extends PurchaseOrder {
  items: PurchaseOrderItem[];
}
export interface PurchaseOrderItemInput {
  materialCode?: string;
  materialName?: string;
  model?: string;
  quantity?: number;
  unit?: string;
  taxPrice?: number;
  taxAmount?: number;
  itemProjectName?: string;
  remark?: string;
}

export const listPurchaseOrders = (params?: {
  projectId?: string;
  parseStatus?: string;
  supplierId?: string;
  keyword?: string;
}) => requestClient.get<PurchaseOrder[]>('/procurement/orders', { params });
export const getPurchaseOrder = (id: string) =>
  requestClient.get<PurchaseOrderDetail>(`/procurement/orders/${id}`);
export const createPurchaseOrder = (data: {
  projectId: string;
  orderNo: string;
  orderName?: string;
  customerOrderNo?: string;
  supplierId?: string;
  supplierOwner?: string;
  ourBuyer?: string;
  orderDate?: string;
  deliveryDate?: string;
  deliveryAddress?: string;
  deliveryAddressId?: string;
  remark?: string;
  items?: PurchaseOrderItemInput[];
}) => requestClient.post<PurchaseOrderDetail>('/procurement/orders', data);
export const importPurchaseOrders = (data: {
  projectId?: string;
  orderRemark?: string;
  normalizedCsv?: string;
  records?: Record<string, string>[];
  sourceDocumentBase64?: string;
  sourceDocumentFileName?: string;
  sourceDocumentMimeType?: string;
  sourceDocumentPreviewHtml?: string;
}) => requestClient.post<PurchaseOrderDetail[]>('/procurement/orders/import', data);
export const sendPurchaseOrder = (id: string, data?: { note?: string }) =>
  requestClient.post<PurchaseOrder>(`/procurement/orders/${id}/send`, data ?? {});
export const revokePurchaseOrder = (id: string, data?: { reason?: string }) =>
  requestClient.post<PurchaseOrder>(`/procurement/orders/${id}/revoke`, data ?? {});
export const setPurchaseOrderPresetBatches = (
  id: string,
  data: { mode?: 'split' | 'whole'; batches?: PresetBatch[]; requiredDate?: string; quantity?: number; reason?: string },
) => requestClient.post<PurchaseOrderDetail>(`/procurement/orders/${id}/preset-batches`, data);
export const savePurchaseOrderPreviewHtml = (id: string, previewHtml: string) =>
  requestClient.post(`/procurement/orders/${id}/preview-html`, { previewHtml });
export const updatePurchaseOrder = (
  id: string,
  data: Partial<{
    orderName: string;
    remark: string;
    supplierId: string;
    supplierOwner: string;
    ourBuyer: string;
    orderDate: string;
    deliveryDate: string;
    deliveryAddress: string;
    deliveryAddressId: string;
  }>,
) => requestClient.put<PurchaseOrderDetail>(`/procurement/orders/${id}`, data);
export const deletePurchaseOrder = (id: string) =>
  requestClient.delete(`/procurement/orders/${id}`);

// ── 订单跟进 / 派单任务 ─────────────────────────────────────────────────────
export interface TaskDailyReport {
  reportDate: string;
  progressMode: string;
  stageProgresses: Record<string, unknown>[];
  processProgresses: Record<string, unknown>[];
  note: string;
  attachmentName: string;
  submittedAt: string;
  updatedAt: string;
  createdAt: string;
}
export interface TaskEarlyPickupRequest {
  id: string;
  requestId: string;
  orderId: null | string;
  taskId: string;
  requiredDate: string;
  pickupDate: string;
  priority: string;
  reason: string;
  source: string;
  status: string;
  batchRequests: Record<string, unknown>[];
  batchCount: number;
  createdAt: string;
}
export interface PurchaseTask {
  id: string;
  taskNo: null | string;
  orderId: string;
  orderNo: null | string;
  supplierId: null | string;
  supplierName: null | string;
  materialCode: null | string;
  materialName: null | string;
  model: null | string;
  quantity: number;
  unit: null | string;
  startDate: null | string;
  dueDate: null | string;
  ownerId: null | string;
  ownerName: null | string;
  status: string; // 未更新 | 待发送 | 已撤回 | 已确认 | 进行中 | 异常 | 已完成
  progress: number;
  lastUpdateDate: null | string;
  supplierConfirmed: boolean;
  supplierConfirmedAt: null | string;
  promisedDate: null | string;
  supplierContact: null | string;
  confirmNote: null | string;
  baselineLocked: boolean;
  baselineLockedAt: null | string;
  baselineVersion: number;
  baselineNote: null | string;
  baselinePlan: null | Record<string, unknown>[];
  dailyReports: null | TaskDailyReport[];
  presetBatchMode: null | string;
  presetBatchRequiredDate: null | string;
  presetBatchQuantity: number;
  presetBatchReason: null | string;
  presetBatches: null | Record<string, unknown>[];
  presetBatchCount: number;
  presetBatchStatus: null | string;
  earlyPickupRequests: null | TaskEarlyPickupRequest[];
  planGranularity: null | string;
  risk: null | string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export const listPurchaseTasks = (params?: {
  status?: string;
  supplierId?: string;
  keyword?: string;
}) => requestClient.get<PurchaseTask[]>('/procurement/tasks', { params });
export const getPurchaseTask = (id: string) =>
  requestClient.get<PurchaseTask>(`/procurement/tasks/${id}`);
export const assignTask = (
  id: string,
  data: { supplierId: string; ownerId?: string; ownerName?: string },
) => requestClient.post<PurchaseTask>(`/procurement/tasks/${id}/assign`, data);
export const confirmTask = (
  id: string,
  data?: { promisedDate?: string; supplierContact?: string; note?: string },
) => requestClient.post<PurchaseTask>(`/procurement/tasks/${id}/confirm`, data ?? {});
export const lockTaskBaseline = (
  id: string,
  data: {
    baselinePlan: Record<string, unknown>[];
    note?: string;
    supplierFinalConfirmed: boolean;
    confirmationText?: string;
  },
) => requestClient.post<PurchaseTask>(`/procurement/tasks/${id}/lock-baseline`, data);
export const submitTaskDailyReport = (
  id: string,
  data: {
    reportDate?: string;
    progressMode?: string;
    stageProgresses: Record<string, unknown>[];
    processProgresses?: Record<string, unknown>[];
    note?: string;
    attachmentName?: string;
  },
) => requestClient.post<PurchaseTask>(`/procurement/tasks/${id}/daily-report`, data);
export const addTaskEarlyPickup = (id: string, data: Record<string, unknown>) =>
  requestClient.post<PurchaseTask>(`/procurement/tasks/${id}/early-pickup`, data);
export const updateTaskEarlyPickup = (
  id: string,
  requestId: string,
  data: Record<string, unknown>,
) => requestClient.post<PurchaseTask>(`/procurement/tasks/${id}/early-pickup/${requestId}`, data);

// ── 生产批次（头 + 四环节） ─────────────────────────────────────────────────
export interface ProductionBatchStage {
  id: string;
  batchId: string;
  stage: string; // stocking | production | inspection | packing
  stageName: null | string; // 备货/生产/质检/打包发货
  seq: number;
  weight: number;
  plannedDays: null | number;
  status: string; // pending | in_progress | done | abnormal
  progress: number;
  dailyNote: null | string;
  updatedAt: string;
}
export interface ProductionBatch {
  id: string;
  batchNo: string;
  taskId: string;
  orderNo: null | string;
  supplierId: null | string;
  supplierName: null | string;
  batchName: null | string;
  quantity: number;
  currentStage: string;
  progress: number;
  abnormal: boolean;
  note: null | string;
  recoveryPlan: null | string;
  estimatedFinish: null | string;
  actualFinish: null | string;
  planMode: null | string;
  granularity: null | string;
  totalSets: number;
  batchSets: number;
  batchRatio: number;
  pickupSource: null | string;
  pickupRequestId: null | string;
  pickupRequiredDate: null | string;
  pickupReason: null | string;
  arrivalListStatus: null | string;
  arrivalListGeneratedAt: null | string;
  arrivalListDetails: null | Record<string, unknown>;
  deliveryNoteNo: null | string;
  deliveryNoteStatus: null | string;
  deliveryNoteGeneratedAt: null | string;
  deliveryNoteTemplateVersion: null | string;
  deliveryNoteDetails: null | Record<string, unknown>;
  materialDetails: null | Record<string, unknown>[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}
export interface ProductionBatchDetail extends ProductionBatch {
  stages: ProductionBatchStage[];
}

export const listBatches = (params?: {
  taskId?: string;
  supplierId?: string;
  stage?: string;
  keyword?: string;
}) => requestClient.get<ProductionBatch[]>('/procurement/batches', { params });
export const getBatch = (id: string) =>
  requestClient.get<ProductionBatchDetail>(`/procurement/batches/${id}`);
export const createBatch = (data: {
  taskId: string;
  batchNo?: string;
  batchName?: string;
  quantity?: number;
  planMode?: string;
  granularity?: string;
  totalSets?: number;
  batchSets?: number;
  batchRatio?: number;
  estimatedFinish?: string;
  note?: string;
  materialDetails?: Record<string, unknown>[];
  stages?: { stage: string; plannedDays?: number }[];
}) => requestClient.post<ProductionBatchDetail>('/procurement/batches', data);
export const updateStageProgress = (
  id: string,
  data: { stage: string; progress: number; dailyNote?: string },
) => requestClient.post<ProductionBatchDetail>(`/procurement/batches/${id}/stage-progress`, data);
export const markBatchAbnormal = (
  id: string,
  data: { abnormal: boolean; note?: string; recoveryPlan?: string },
) => requestClient.post<ProductionBatchDetail>(`/procurement/batches/${id}/abnormal`, data);
export const generateBatchArrivalList = (id: string) =>
  requestClient.post<ProductionBatchDetail>(`/procurement/batches/${id}/arrival-list`);

// ── 送货单（批次 JSON 列上的操作） ──────────────────────────────────────────
export const listDeliveryNotes = (params?: {
  supplierId?: string;
  status?: string;
  onlyDispatched?: boolean;
}) => requestClient.get<ProductionBatch[]>('/procurement/delivery-notes', { params });
export const getDeliveryNote = (key: string) =>
  requestClient.get<ProductionBatchDetail>(`/procurement/delivery-notes/${key}`);
export const getDeliveryNoteTemplate = () =>
  requestClient.get<{ templateVersion: string; templateFile: string }>(
    '/procurement/delivery-notes/template',
  );
export const generateDeliveryNote = (id: string) =>
  requestClient.post<ProductionBatchDetail>(`/procurement/batches/${id}/delivery-note/generate`);
export const saveDeliveryNote = (id: string, draft: Record<string, unknown>) =>
  requestClient.post<ProductionBatchDetail>(`/procurement/batches/${id}/delivery-note/save`, draft);
export const dispatchDeliveryNote = (id: string, draft?: Record<string, unknown>) =>
  requestClient.post<ProductionBatchDetail>(
    `/procurement/batches/${id}/delivery-note/dispatch`,
    draft ?? {},
  );

// ── 进度规则 ──────────────────────────────────────────────────────────────
export const getProgressRule = () =>
  requestClient.get<Record<string, unknown>>('/procurement/progress-rule');
export const updateProgressRule = (data: { config: Record<string, unknown> }) =>
  requestClient.put<Record<string, unknown>>('/procurement/progress-rule', data);

// ── 合同与电子章 ──────────────────────────────────────────────────────────
export interface Contract {
  id: string;
  contractNo: string;
  projectId: null | string;
  orderId: null | string;
  supplierId: null | string;
  supplierName: null | string;
  status: string; // draft | generated | sealing | sealed | returned | archived
  originalFileId: null | string;
  sealedFileId: null | string;
  returnFileId: null | string;
  version: number;
  sealVersion: number;
  qysContractId: null | string;
  qysStatus: null | string;
  qysDownloadUrl: null | string;
  remark: null | string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export const listContracts = (params?: {
  status?: string;
  projectId?: string;
  orderId?: string;
  supplierId?: string;
  keyword?: string;
}) => requestClient.get<Contract[]>('/procurement/contracts', { params });
export const getContract = (id: string) =>
  requestClient.get<Contract>(`/procurement/contracts/${id}`);
export const createContract = (data: {
  contractNo: string;
  orderId?: string;
  projectId?: string;
  supplierId?: string;
  remark?: string;
}) => requestClient.post<Contract>('/procurement/contracts', data);
export const generateContract = (id: string, data: { originalFileId: string }) =>
  requestClient.post<Contract>(`/procurement/contracts/${id}/generate`, data);
export const sealContract = (id: string, data?: { sealId?: string; sendImmediately?: boolean }) =>
  requestClient.post<Contract>(`/procurement/contracts/${id}/seal`, data ?? {});
export const reviewContract = (id: string, data?: { returnFileId?: string }) =>
  requestClient.post<Contract>(`/procurement/contracts/${id}/review`, data ?? {});
export const revokeContract = (id: string, data?: { reason?: string }) =>
  requestClient.post<Contract>(`/procurement/contracts/${id}/revoke`, data ?? {});

export interface SealConfig {
  id: string;
  sealName: string;
  sealFileId: null | string;
  allowedRoles: string[];
  enabled: boolean;
  version: number;
  remark: null | string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export const listSealConfigs = (params?: { enabled?: boolean; keyword?: string }) =>
  requestClient.get<SealConfig[]>('/procurement/seals', { params });
export const createSealConfig = (data: {
  sealName: string;
  allowedRoles?: string[];
  sealFileId?: string;
  remark?: string;
}) => requestClient.post<SealConfig>('/procurement/seals', data);
export const updateSealConfig = (
  id: string,
  data: Partial<{ sealName: string; allowedRoles: string[]; enabled: boolean; remark: string }>,
) => requestClient.post<SealConfig>(`/procurement/seals/${id}/update`, data);

// ── 状态提醒 / 异常 ─────────────────────────────────────────────────────────
export interface StatusReminder {
  key: string;
  type: string;
  targetType: string;
  targetId: string;
  targetNo: null | string;
  orderId: null | string;
  orderNo: null | string;
  taskId: null | string;
  supplierId: null | string;
  supplierName: null | string;
  reason: string;
  ageHours: number;
  level: string;
}
export const listStatusReminders = (params?: { type?: string }) =>
  requestClient.get<StatusReminder[]>('/procurement/status-reminders', { params });

export interface ProcurementException {
  id: string;
  source: string;
  sourceType: string;
  batchId: null | string;
  batchNo: null | string;
  taskId: null | string;
  taskNo: null | string;
  orderId: null | string;
  orderNo: null | string;
  supplierId: null | string;
  supplierName: null | string;
  reason: string;
  recoveryPlan: null | string;
  level: string;
  createdAt: null | string;
}
export const listExceptions = (params?: { sourceType?: string; supplierId?: string }) =>
  requestClient.get<ProcurementException[]>('/procurement/exceptions', { params });
export const urgeException = (id: string, data?: { note?: string }) =>
  requestClient.post(`/procurement/exceptions/${id}/urge`, data ?? {});
export const respondException = (
  id: string,
  data: { recoveryPlan?: string; risk?: string },
) => requestClient.post(`/procurement/exceptions/${id}/respond`, data);

// ── 角色数据范围 / 员工通讯录 ────────────────────────────────────────────────
export interface RoleScope {
  id: string;
  roleKey: string;
  resourceCode: string;
  scopeCode: string;
  remark: null | string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}
export const resolveMyScope = () =>
  requestClient.get<{ resourceCode: string; scope: string }[]>('/procurement/my-scope');
export const listRoleScopes = (params?: { roleKey?: string; resourceCode?: string }) =>
  requestClient.get<RoleScope[]>('/procurement/role-scopes', { params });
export const upsertRoleScope = (data: {
  roleKey: string;
  resourceCode: string;
  scopeCode: string;
  remark?: string;
}) => requestClient.post<RoleScope>('/procurement/role-scopes', data);
export const deleteRoleScope = (id: string) =>
  requestClient.delete(`/procurement/role-scopes/${id}`);

export interface Employee {
  id: string;
  logtoId: string;
  name: null | string;
  account: null | string;
  email: null | string;
  phone: null | string;
  primaryDept: null | string;
  depts: string[];
  status: null | string;
  remark: null | string;
}
export const listEmployees = (params?: { keyword?: string }) =>
  requestClient.get<Employee[]>('/procurement/employees', { params });
export const getEmployee = (id: string) =>
  requestClient.get<Employee>(`/procurement/employees/${id}`);

// 采购请购需求（来自 APS 缺料预警入站落库）
export interface PurchaseRequirement {
  id: string;
  source: string;
  projectId: null | string;
  componentId: null | string;
  orderId: null | string;
  skuId: string;
  skuCode: null | string;
  requiredQty: null | number;
  availableQty: null | number;
  shortageQty: number;
  status: string;
  handledBy: null | string;
  handledAt: null | string;
  note: null | string;
  createdAt: string;
  updatedAt: string;
}
export const listRequirements = (params?: { status?: string; keyword?: string }) =>
  requestClient.get<PurchaseRequirement[]>('/procurement/requirements', { params });
export const handleRequirement = (
  id: string,
  data: { action: 'handle' | 'ignore'; note?: string },
) => requestClient.post(`/procurement/requirements/${id}/handle`, data);
