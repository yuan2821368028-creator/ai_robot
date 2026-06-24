/**
 * 物料与BOM（material）业务接口。经 BFF 模块宿主挂载于 /api/material/*。
 * requestClient 自动解包 {code,data,message} 信封并返回 data。
 */
import { requestClient } from '#/api/request';

// ── 看板 ──────────────────────────────────────────────────────────────────
export interface MaterialDashboard {
  totalItems: number;
  enabledItems: number;
  disabledItems: number;
  strategicItems: number;
  categoryCount: number;
}

export const getMaterialDashboard = () =>
  requestClient.get<MaterialDashboard>('/material/dashboard');

// ── 物料分类 ──────────────────────────────────────────────────────────────
export interface Category {
  id: string;
  parentId: null | string;
  code: string;
  name: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export const listCategories = () =>
  requestClient.get<Category[]>('/material/categories');
export const createCategory = (data: {
  code: string;
  name: string;
  parentId?: null | string;
  sortOrder?: number;
}) => requestClient.post<Category>('/material/categories', data);
export const updateCategory = (
  id: string,
  data: Partial<{ name: string; parentId: null | string; sortOrder: number }>,
) => requestClient.put<Category>(`/material/categories/${id}`, data);
export const deleteCategory = (id: string) =>
  requestClient.delete(`/material/categories/${id}`);

// ── 物料主数据 ────────────────────────────────────────────────────────────
export interface Item {
  id: string;
  code: string;
  name: string;
  categoryId: null | string;
  categoryName: null | string;
  uomId: null | string;
  uomName: null | string;
  spec: null | string;
  brand: null | string;
  model: null | string;
  materialType: null | string;
  sku: null | string;
  referencePrice: null | string;
  isStrategic: boolean;
  status: string; // '1' 启用 / '0' 停用
  source: string; // u8 / manual
  u8SyncedAt: null | string;
  remark: null | string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export const listItems = (params?: {
  keyword?: string;
  categoryId?: string;
  status?: string;
}) => requestClient.get<Item[]>('/material/items', { params });
export const getItem = (id: string) =>
  requestClient.get<Item>(`/material/items/${id}`);
export const createItem = (data: {
  name: string;
  code?: string;
  categoryId?: null | string;
  uomName?: null | string;
  spec?: null | string;
  brand?: null | string;
  model?: null | string;
  materialType?: null | string;
  referencePrice?: null | number | string;
  isStrategic?: boolean;
  remark?: null | string;
}) => requestClient.post<Item>('/material/items', data);
export const updateItem = (
  id: string,
  data: Partial<{
    name: string;
    categoryId: null | string;
    uomName: null | string;
    spec: null | string;
    brand: null | string;
    model: null | string;
    materialType: null | string;
    referencePrice: null | number | string;
    isStrategic: boolean;
    remark: null | string;
  }>,
) => requestClient.put<Item>(`/material/items/${id}`, data);
export const setItemStatus = (id: string, status: string) =>
  requestClient.put<Item>(`/material/items/${id}/status`, { status });
export const deleteItem = (id: string) =>
  requestClient.delete(`/material/items/${id}`);

// ── U8 存货档案导入 ────────────────────────────────────────────────────────
export interface ImportRow {
  code: string;
  name: string;
  categoryCode?: string;
  categoryName?: string;
  uomName?: string;
  spec?: string;
  sku?: string;
  materialType?: string;
  brand?: string;
  referencePrice?: null | number | string;
}
export interface ImportResult {
  scanned: number;
  created: number;
  updated: number;
  skipped: { code: string; name: string; reason: string }[];
}
export const importItems = (rows: ImportRow[]) =>
  requestClient.post<ImportResult>('/material/items/import', { rows });

// ── BOM（标机/组件模板 + 非标项目，递归树）────────────────────────────────
export type BomType = 'component' | 'project' | 'standard';
export interface Bom {
  id: string;
  code: string;
  name: string;
  bomType: BomType;
  projectId: null | string;
  status: string; // draft / submitted / confirmed / published
  version: string;
  versionLabel: null | string;
  productModel: null | string;
  runningDirection: null | string;
  chuteCount: null | number;
  remark: null | string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}
export interface BomNode {
  id: string;
  bomId: string;
  parentId: null | string;
  nodeType: string; // discipline_group / sub_bom / material
  discipline: null | string;
  title: null | string;
  refBomId: null | string;
  materialId: null | string;
  materialCode: null | string;
  materialName: null | string;
  specSnapshot: null | string;
  qty: null | string;
  lossRate: null | string;
  unit: null | string;
  lineNo: number;
  isCustomizable: boolean;
  children?: BomNode[];
  _gov?: null | string; // 前端标注：治理专业（自身或最近祖先专业分组的 discipline）
}
export interface BomTree extends Bom {
  nodes: BomNode[];
}

export const listBoms = (params?: {
  bomType?: string;
  projectId?: string;
  status?: string;
  keyword?: string;
}) => requestClient.get<Bom[]>('/material/boms', { params });
export const getBomTree = (id: string) =>
  requestClient.get<BomTree>(`/material/boms/${id}/tree`);
export const createBom = (data: {
  name: string;
  bomType?: BomType;
  projectId?: null | string;
  productModel?: null | string;
  runningDirection?: null | string;
  chuteCount?: null | number;
  remark?: null | string;
}) => requestClient.post<Bom>('/material/boms', data);
export const updateBom = (
  id: string,
  data: Partial<{
    name: string;
    versionLabel: null | string;
    productModel: null | string;
    runningDirection: null | string;
    chuteCount: null | number;
    remark: null | string;
  }>,
) => requestClient.put<Bom>(`/material/boms/${id}`, data);
export const deleteBom = (id: string) =>
  requestClient.delete(`/material/boms/${id}`);
export const publishBom = (id: string) =>
  requestClient.post<Bom>(`/material/boms/${id}/publish`);
export const submitBom = (id: string) =>
  requestClient.post<Bom>(`/material/boms/${id}/submit`);
export const confirmBom = (id: string) =>
  requestClient.post<Bom>(`/material/boms/${id}/confirm`);

export const addBomNode = (
  bomId: string,
  data: {
    parentId?: null | string;
    nodeType: 'discipline_group' | 'material' | 'sub_bom';
    discipline?: null | string;
    title?: null | string;
    refBomId?: null | string;
    materialId?: null | string;
    qty?: null | number | string;
    lossRate?: null | number | string;
    unit?: null | string;
  },
) => requestClient.post<BomNode>(`/material/boms/${bomId}/nodes`, data);
export const updateBomNode = (
  id: string,
  data: Partial<{
    title: string;
    qty: null | number | string;
    lossRate: null | number | string;
    unit: null | string;
    discipline: string;
  }>,
) => requestClient.put<BomNode>(`/material/bom-nodes/${id}`, data);
export const deleteBomNode = (id: string) =>
  requestClient.delete(`/material/bom-nodes/${id}`);

export const DISCIPLINE_LABELS: Record<string, string> = {
  mechanical: '机械',
  electrical: '电气',
  software: '软件',
  algorithm: '算法',
  testing: '测试',
};
export const BOM_TYPE_LABELS: Record<string, string> = {
  standard: '标机模板',
  component: '组件模板',
  project: '非标项目',
};
export const BOM_STATUS_LABELS: Record<string, string> = {
  draft: '草稿',
  submitted: '已提交',
  confirmed: '已确认',
  published: '已发布',
};

// ── 硬专业（由用户岗位推导）──────────────────────────────────────────────────
export const listMyDisciplines = () =>
  requestClient.get<string[]>('/material/my-disciplines');
