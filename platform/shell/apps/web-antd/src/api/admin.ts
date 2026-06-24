/**
 * 平台组织/系统管理 API（走 Vben requestClient，BFF 返回 {code,data} 信封）。
 */
import { requestClient } from '#/api/request';

export interface Dept {
  id: string;
  path: string;
  name: string;
  pid: string | null;
  status: string;
  remark?: string;
  createTime?: string;
  userCount?: number;
  children?: Dept[];
}
export interface User {
  id: string;
  account?: string;
  email?: string;
  name: string;
  gender?: string;
  phone?: string;
  primary_dept?: string;
  status: string;
  remark?: string;
  logto_id?: string;
  createTime?: string;
}
export interface Role {
  id: string;
  key: string;
  name: string;
  dataScope: string;
  dataScopeLabel: string;
  status: string;
  remark?: string;
  builtin: boolean;
  createTime?: string;
}

// 部门
export const getDepartments = () => requestClient.get<Dept[]>('/admin/departments');
export const createDepartment = (d: Partial<Dept>) => requestClient.post('/admin/departments', d);
export const updateDepartment = (d: Partial<Dept>) => requestClient.put('/admin/departments', d);
export const deleteDepartment = (path: string) =>
  requestClient.delete('/admin/departments', { params: { path } });

// 用户
export const getUsers = (params: {
  dept?: string;
  q?: string;
  page?: number;
  pageSize?: number;
}) => requestClient.get<{ items: User[]; total: number }>('/admin/users', { params });
export const createUser = (u: Partial<User>) => requestClient.post('/admin/users', u);
export const updateUser = (id: string, u: Partial<User>) =>
  requestClient.put(`/admin/users/${id}`, u);
export const deleteUser = (id: string) => requestClient.delete(`/admin/users/${id}`);

// 角色
export const getRoles = (q?: string) => requestClient.get<Role[]>('/admin/roles', { params: { q } });
export const createRole = (r: any) => requestClient.post('/admin/roles', r);
export const updateRole = (id: string, r: any) => requestClient.put(`/admin/roles/${id}`, r);
export const deleteRole = (id: string) => requestClient.delete(`/admin/roles/${id}`);
export const getRolePermissions = (id: string) =>
  requestClient.get<string[]>(`/admin/roles/${id}/permissions`);
export const getRoleDepts = (id: string) => requestClient.get<string[]>(`/admin/roles/${id}/depts`);
export interface PermNode {
  key: string;
  title: string;
  type: 'button' | 'catalog' | 'menu';
  perm?: string;
  children?: PermNode[];
}
export const getPermissionTree = () => requestClient.get<PermNode[]>('/admin/permission-tree');

// 菜单
export const getMenus = () => requestClient.get<any[]>('/admin/menus');

// 用户 → 角色
export const getUserRoles = (logtoId: string) =>
  requestClient.get<string[]>(`/admin/users/${logtoId}/roles`);
export const setUserRoles = (logtoId: string, roles: string[]) =>
  requestClient.put(`/admin/users/${logtoId}/roles`, { roles });

// 岗位
export interface Position {
  id: string;
  code: string;
  name: string;
  sort: number;
  status: string;
  remark?: string;
  memberCount?: number;
  createTime?: string;
}
export const getPositions = () => requestClient.get<Position[]>('/admin/positions');
export const createPosition = (d: Partial<Position>) => requestClient.post('/admin/positions', d);
export const updatePosition = (id: string, d: Partial<Position>) =>
  requestClient.put(`/admin/positions/${id}`, d);
export const deletePosition = (id: string) => requestClient.delete(`/admin/positions/${id}`);
export const getPositionMembers = (id: string) =>
  requestClient.get<any[]>(`/admin/positions/${id}/members`);

// 用户 → 岗位 分配
export const getUserPositions = (logtoId: string) =>
  requestClient.get<string[]>(`/admin/users/${logtoId}/positions`);
export const setUserPositions = (logtoId: string, positions: string[]) =>
  requestClient.put(`/admin/users/${logtoId}/positions`, { positions });

// 数据字典
export const getDictTypes = () => requestClient.get<any[]>('/admin/dict/types');
export const createDictType = (d: any) => requestClient.post('/admin/dict/types', d);
export const updateDictType = (id: string, d: any) => requestClient.put(`/admin/dict/types/${id}`, d);
export const deleteDictType = (id: string) => requestClient.delete(`/admin/dict/types/${id}`);
export const getDictItems = (type: string) =>
  requestClient.get<any[]>('/admin/dict/items', { params: { type } });
export const createDictItem = (d: any) => requestClient.post('/admin/dict/items', d);
export const updateDictItem = (id: string, d: any) => requestClient.put(`/admin/dict/items/${id}`, d);
export const deleteDictItem = (id: string) => requestClient.delete(`/admin/dict/items/${id}`);

// 参数设置（配置中心）
export const getConfigList = () =>
  requestClient.get<{ key: string; value: unknown }[]>('/config');
export const setConfig = (key: string, value: unknown, description?: string) =>
  requestClient.put(`/config/${key}`, { value, description });

// 通知公告
export const getAnnouncements = () => requestClient.get<any[]>('/admin/announcements');
export const createAnnouncement = (d: any) => requestClient.post('/admin/announcements', d);
export const updateAnnouncement = (id: string, d: any) =>
  requestClient.put(`/admin/announcements/${id}`, d);
export const deleteAnnouncement = (id: string) => requestClient.delete(`/admin/announcements/${id}`);

// 登录日志 / 客户端（Logto 代理）
export const getLoginLogs = () => requestClient.get<any[]>('/admin/login-logs');
export const getClients = () => requestClient.get<any[]>('/admin/clients');

// 缓存监控 / 在线用户
export interface CacheInfo {
  info: Record<string, string>;
  dbSize: number;
  commandStats: { name: string; value: number }[];
}
export interface OnlineSession {
  sub: string;
  name?: string;
  roles: string[];
  ip?: string;
  ua?: string;
  loginAt: number;
  lastAt: number;
}
export const getCacheInfo = () => requestClient.get<CacheInfo>('/admin/cache');
export const getOnlineUsers = (params?: { account?: string; ip?: string }) =>
  requestClient.get<{ items: OnlineSession[]; total: number }>('/admin/online', {
    params,
  });
export const forceLogout = (sub: string) =>
  requestClient.delete(`/admin/online/${encodeURIComponent(sub)}`);
