import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

export const SCOPES = [
  { value: 'all', label: '全部数据权限' },
  { value: 'custom', label: '自定数据权限' },
  { value: 'dept', label: '本部门数据权限' },
  { value: 'dept_and_child', label: '本部门及以下数据权限' },
  { value: 'self', label: '仅本人数据权限' },
];

export const querySchema = (): VbenFormProps['schema'] => [
  {
    component: 'Input',
    fieldName: 'name',
    label: '角色名称',
    componentProps: { placeholder: '请输入角色名称', allowClear: true },
  },
  {
    component: 'Input',
    fieldName: 'key',
    label: '角色标识',
    componentProps: { placeholder: '请输入角色标识', allowClear: true },
  },
];

export const columns: VxeGridProps['columns'] = [
  { type: 'seq', width: 50, title: '#' },
  { field: 'name', title: '角色名称', minWidth: 160 },
  { field: 'key', title: '角色标识', minWidth: 160 },
  { field: 'dataScopeLabel', title: '数据范围', minWidth: 160 },
  {
    field: 'status',
    title: '状态',
    width: 90,
    slots: { default: 'status' },
  },
  { field: 'createTime', title: '创建时间', minWidth: 170 },
  {
    title: '操作',
    fixed: 'right',
    width: 200,
    resizable: false,
    slots: { default: 'action' },
  },
];
