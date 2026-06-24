import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

export const querySchema = (): VbenFormProps['schema'] => [
  {
    component: 'Input',
    fieldName: 'q',
    label: '关键字',
    componentProps: { placeholder: '搜索姓名 / 账号 / 邮箱', allowClear: true },
  },
];

export function shortDept(path?: string): string {
  return path ? path.split('/').slice(1).join(' / ') : '';
}

export const columns: VxeGridProps['columns'] = [
  { type: 'seq', width: 50, title: '#' },
  { field: 'account', title: '账号', minWidth: 140 },
  { field: 'name', title: '姓名', minWidth: 110 },
  {
    field: 'primary_dept',
    title: '部门',
    minWidth: 160,
    slots: { default: 'dept' },
  },
  { field: 'phone', title: '手机', minWidth: 130 },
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
