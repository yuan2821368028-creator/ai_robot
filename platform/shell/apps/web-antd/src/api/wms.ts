/**
 * WMS（仓储管理）业务接口。经 BFF 模块宿主挂载于 /api/wms/*。
 * requestClient 自动解包 {code,data,message} 信封并返回 data。
 */
import { requestClient } from '#/api/request';

// ── 仓库 ────────────────────────────────────────────────────────────────
export interface Warehouse {
  id: string;
  code: string;
  name: string;
  region: null | string;
  timezone: string;
  status: string; // active | inactive
  notes: null | string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export const listWarehouses = (params?: { keyword?: string; status?: string }) =>
  requestClient.get<Warehouse[]>('/wms/warehouses', { params });
export const getWarehouse = (id: string) =>
  requestClient.get<Warehouse>(`/wms/warehouses/${id}`);
export const createWarehouse = (data: {
  code: string;
  name: string;
  region?: string;
  timezone?: string;
  notes?: string;
}) => requestClient.post<Warehouse>('/wms/warehouses', data);
export const updateWarehouse = (
  id: string,
  data: Partial<{
    name: string;
    region: string;
    timezone: string;
    status: string;
    notes: string;
  }>,
) => requestClient.put<Warehouse>(`/wms/warehouses/${id}`, data);
export const deleteWarehouse = (id: string) =>
  requestClient.delete(`/wms/warehouses/${id}`);

// ── 物料 SKU ─────────────────────────────────────────────────────────────
export interface Sku {
  id: string;
  code: string;
  name: string;
  spec: null | string;
  category: null | string;
  material: null | string;
  brand: null | string;
  unit: string;
  safetyStock: number;
  isActive: boolean;
  isErpSynced: boolean;
  notes: null | string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  totalQty?: number;
}

export const listSkus = (params?: {
  keyword?: string;
  category?: string;
  isActive?: boolean;
}) => requestClient.get<Sku[]>('/wms/skus', { params });
export const getSku = (id: string) => requestClient.get<Sku>(`/wms/skus/${id}`);
export const createSku = (data: {
  code: string;
  name: string;
  spec?: string;
  category?: string;
  material?: string;
  brand?: string;
  unit?: string;
  safetyStock?: number;
  isActive?: boolean;
  isErpSynced?: boolean;
  notes?: string;
}) => requestClient.post<Sku>('/wms/skus', data);
export const updateSku = (
  id: string,
  data: Partial<{
    name: string;
    spec: string;
    category: string;
    material: string;
    brand: string;
    unit: string;
    safetyStock: number;
    isActive: boolean;
    isErpSynced: boolean;
    notes: string;
  }>,
) => requestClient.put<Sku>(`/wms/skus/${id}`, data);
export const deleteSku = (id: string) => requestClient.delete(`/wms/skus/${id}`);

// ── 库位 ────────────────────────────────────────────────────────────────
export interface Slot {
  id: string;
  warehouseId: string;
  warehouseName: null | string;
  code: string;
  zone: null | string;
  status: string; // idle | occupied | locked | disabled
  notes: null | string;
  createdAt: string;
  updatedAt: string;
  qty?: number;
}

export const listSlots = (params?: {
  warehouseId?: string;
  status?: string;
  keyword?: string;
}) => requestClient.get<Slot[]>('/wms/slots', { params });
export const getSlot = (id: string) => requestClient.get<Slot>(`/wms/slots/${id}`);
export const createSlot = (data: {
  warehouseId: string;
  code: string;
  zone?: string;
  status?: string;
  notes?: string;
}) => requestClient.post<Slot>('/wms/slots', data);
export const updateSlot = (
  id: string,
  data: Partial<{ code: string; zone: string; status: string; notes: string }>,
) => requestClient.put<Slot>(`/wms/slots/${id}`, data);
export const deleteSlot = (id: string) =>
  requestClient.delete(`/wms/slots/${id}`);

// ── 仓库人员分配 ──────────────────────────────────────────────────────────
export interface WarehouseAssignment {
  id: string;
  userId: string;
  userName: null | string;
  warehouseId: string;
  warehouseName: null | string;
  primaryRole: null | string;
  assignedAt: string;
}

export const listAssignments = (params?: {
  warehouseId?: string;
  userId?: string;
}) => requestClient.get<WarehouseAssignment[]>('/wms/assignments', { params });
export const assignWarehouse = (data: {
  userId: string;
  warehouseId: string;
  primaryRole?: string;
}) => requestClient.post<{ id: string }>('/wms/assignments', data);
export const unassignWarehouse = (id: string) =>
  requestClient.delete(`/wms/assignments/${id}`);

// ── 入库：收货单 ──────────────────────────────────────────────────────────
export interface ReceiptLine {
  id: string;
  receiptId: string;
  skuId: string;
  skuCode: null | string;
  skuName: null | string;
  unit: null | string;
  expectedQty: number;
  receivedQty: number;
  putawayQty: number;
  slotId: null | string;
  slotCode: null | string;
  status: string; // pending | received | putaway_done
  sort: number;
}

export interface Receipt {
  id: string;
  code: string;
  warehouseId: string;
  warehouseName: null | string;
  supplierName: null | string;
  projectCode: null | string;
  status: string; // draft | received | putaway_done | cancelled
  expectedAt: null | string;
  receivedAt: null | string;
  notes: null | string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ReceiptDetail extends Receipt {
  lines: ReceiptLine[];
}

export const listReceipts = (params?: {
  status?: string;
  warehouseId?: string;
  keyword?: string;
}) => requestClient.get<Receipt[]>('/wms/receipts', { params });
export const getReceipt = (id: string) =>
  requestClient.get<ReceiptDetail>(`/wms/receipts/${id}`);
export const createReceipt = (data: {
  warehouseId: string;
  supplierName?: string;
  projectCode?: string;
  expectedAt?: string;
  notes?: string;
  lines?: { skuId: string; expectedQty?: number }[];
}) => requestClient.post<ReceiptDetail>('/wms/receipts', data);
export const updateReceipt = (
  id: string,
  data: Partial<{
    supplierName: string;
    projectCode: string;
    expectedAt: string;
    notes: string;
  }>,
) => requestClient.put<ReceiptDetail>(`/wms/receipts/${id}`, data);
export const deleteReceipt = (id: string) =>
  requestClient.delete(`/wms/receipts/${id}`);
export const receiveReceipt = (
  id: string,
  items: { lineId: string; receivedQty: number }[],
) => requestClient.post<ReceiptDetail>(`/wms/receipts/${id}/receive`, { items });
export const putawayReceipt = (
  id: string,
  items: { lineId: string; slotId: string; qty: number }[],
) => requestClient.post<ReceiptDetail>(`/wms/receipts/${id}/putaway`, { items });

// ── 库存查询 ──────────────────────────────────────────────────────────────
export interface InventoryRow {
  id: string;
  skuId: string;
  skuCode: null | string;
  skuName: null | string;
  unit: null | string;
  slotId: string;
  slotCode: null | string;
  warehouseId: string;
  warehouseName: null | string;
  qty: number;
  reservedQty: number;
  availableQty: number;
}

export interface InventorySummaryRow {
  skuId: string;
  skuCode: string;
  skuName: string;
  unit: string;
  totalQty: number;
  reservedQty: number;
  availableQty: number;
  safetyStock: number;
  belowSafety: boolean;
}

export const listInventory = (params?: {
  warehouseId?: string;
  skuId?: string;
  keyword?: string;
}) => requestClient.get<InventoryRow[]>('/wms/inventory', { params });
export const getInventorySummary = (params?: {
  keyword?: string;
  belowSafetyOnly?: boolean;
}) => requestClient.get<InventorySummaryRow[]>('/wms/inventory/summary', { params });

// ── 出库：出库单 ──────────────────────────────────────────────────────────
export interface OutboundLine {
  id: string;
  orderId: string;
  skuId: string;
  skuCode: null | string;
  skuName: null | string;
  unit: null | string;
  expectedQty: number;
  pickedQty: number;
  slotId: null | string;
  slotCode: null | string;
  status: string; // pending | picked
  sort: number;
}

export interface Outbound {
  id: string;
  code: string;
  warehouseId: string;
  warehouseName: null | string;
  departmentName: null | string;
  requesterName: null | string;
  projectCode: null | string;
  status: string; // draft | picking | shipped | cancelled
  expectedAt: null | string;
  shippedAt: null | string;
  notes: null | string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface OutboundDetail extends Outbound {
  lines: OutboundLine[];
}

export const listOutbound = (params?: {
  status?: string;
  warehouseId?: string;
  keyword?: string;
}) => requestClient.get<Outbound[]>('/wms/outbound', { params });
export const getOutbound = (id: string) =>
  requestClient.get<OutboundDetail>(`/wms/outbound/${id}`);
export const createOutbound = (data: {
  warehouseId: string;
  departmentName?: string;
  requesterName?: string;
  projectCode?: string;
  expectedAt?: string;
  notes?: string;
  lines?: { skuId: string; expectedQty?: number }[];
}) => requestClient.post<OutboundDetail>('/wms/outbound', data);
export const updateOutbound = (
  id: string,
  data: Partial<{
    departmentName: string;
    requesterName: string;
    projectCode: string;
    expectedAt: string;
    notes: string;
  }>,
) => requestClient.put<OutboundDetail>(`/wms/outbound/${id}`, data);
export const deleteOutbound = (id: string) =>
  requestClient.delete(`/wms/outbound/${id}`);
export const pickOutbound = (
  id: string,
  items: { lineId: string; slotId: string; qty: number }[],
) => requestClient.post<OutboundDetail>(`/wms/outbound/${id}/pick`, { items });
export const shipOutbound = (id: string) =>
  requestClient.post<OutboundDetail>(`/wms/outbound/${id}/ship`, {});
export const cancelOutbound = (id: string) =>
  requestClient.post<OutboundDetail>(`/wms/outbound/${id}/cancel`, {});

// ── 库位调拨 ──────────────────────────────────────────────────────────────
export const transferStock = (data: {
  skuId: string;
  fromSlotId: string;
  toSlotId: string;
  qty: number;
}) => requestClient.post<{ ok: true }>('/wms/transfer', data);

export interface TransferRecord {
  id: string;
  skuId: string;
  skuCode: null | string;
  skuName: null | string;
  unit: null | string;
  fromSlotId: string;
  fromSlotCode: null | string;
  toSlotId: string;
  toSlotCode: null | string;
  warehouseName: null | string;
  qty: number;
  performedBy: string;
  performedName: null | string;
  createdAt: string;
}

export const listTransfers = (params?: {
  warehouseId?: string;
  keyword?: string;
  limit?: number;
}) => requestClient.get<TransferRecord[]>('/wms/transfers', { params });

// ── 库存台账 ──────────────────────────────────────────────────────────────
export interface InventoryTransaction {
  id: string;
  skuId: string;
  skuCode: null | string;
  skuName: null | string;
  slotId: string;
  slotCode: null | string;
  warehouseName: null | string;
  delta: number;
  reason: string; // putaway | pick | transfer_in | transfer_out | count | adjust
  sourceKind: null | string;
  sourceId: null | string;
  beforeQty: number;
  afterQty: number;
  performedBy: string;
  performedName: null | string;
  createdAt: string;
}

export const listTransactions = (params?: {
  skuId?: string;
  slotId?: string;
  reason?: string;
  warehouseId?: string;
  limit?: number;
}) => requestClient.get<InventoryTransaction[]>('/wms/transactions', { params });

// ── 盘点 ──────────────────────────────────────────────────────────────────
export interface CycleCountLine {
  id: string;
  cycleCountId: string;
  skuId: string;
  skuCode: null | string;
  skuName: null | string;
  unit: null | string;
  slotId: string;
  slotCode: null | string;
  systemQty: number;
  countedQty: null | number;
  diff: null | number;
  status: string; // pending | counted
  sort: number;
}

export interface CycleCount {
  id: string;
  code: string;
  warehouseId: string;
  warehouseName: null | string;
  scopeKind: string; // warehouse | slot
  slotId: null | string;
  slotCode: null | string;
  status: string; // counting | closed | cancelled
  notes: null | string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface CycleCountDetail extends CycleCount {
  lines: CycleCountLine[];
}

export const listCycleCounts = (params?: {
  status?: string;
  warehouseId?: string;
}) => requestClient.get<CycleCount[]>('/wms/cycle-counts', { params });
export const getCycleCount = (id: string) =>
  requestClient.get<CycleCountDetail>(`/wms/cycle-counts/${id}`);
export const createCycleCount = (data: {
  warehouseId: string;
  scopeKind?: string;
  slotId?: string;
  notes?: string;
}) => requestClient.post<CycleCountDetail>('/wms/cycle-counts', data);
export const recordCount = (
  id: string,
  items: { lineId: string; countedQty: number }[],
) => requestClient.post<CycleCountDetail>(`/wms/cycle-counts/${id}/count`, { items });
export const reviewCycleCount = (id: string) =>
  requestClient.post<CycleCountDetail>(`/wms/cycle-counts/${id}/review`, {});
export const deleteCycleCount = (id: string) =>
  requestClient.delete(`/wms/cycle-counts/${id}`);

// ── 看板 / 预警 / 报表 ──────────────────────────────────────────────────────
export interface WmsDashboard {
  skuCount: number;
  warehouseCount: number;
  slotCount: number;
  totalQty: number;
  belowSafetyCount: number;
  pendingReceipts: number;
  pendingOutbounds: number;
}

export interface WmsReport {
  inbound: { receipts: number; qty: number };
  outbound: { orders: number; qty: number };
  byWarehouse: { warehouseId: string; warehouseName: string; qty: number }[];
  byReason: { reason: string; count: number; inQty: number; outQty: number }[];
}

export const getDashboard = () => requestClient.get<WmsDashboard>('/wms/dashboard');
export const listAlerts = (params?: { keyword?: string }) =>
  requestClient.get<InventorySummaryRow[]>('/wms/alerts', { params });
export const scanSafetyStock = () =>
  requestClient.post<{ alerts: number; notified: number }>('/wms/alerts/scan', {});
export const getReports = (params?: {
  from?: string;
  to?: string;
  warehouseId?: string;
}) => requestClient.get<WmsReport>('/wms/reports', { params });
