import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

export const querySchema = (): VbenFormProps['schema'] => [
  {
    component: 'Input',
    fieldName: 'q',
    label: '关键字',
    componentProps: { placeholder: '动作 / 路径 / 操作人' },
  },
];

export const columns: VxeGridProps['columns'] = [
  { type: 'seq', width: 50, title: '#' },
  { field: 'ts', title: '时间', minWidth: 170 },
  { field: 'actor', title: '操作人', minWidth: 140 },
  { field: 'actorKind', title: '类型', width: 100, slots: { default: 'kind' } },
  { field: 'action', title: '动作', minWidth: 220 },
  { field: 'method', title: '方法', width: 90, slots: { default: 'method' } },
  { field: 'status', title: '状态', width: 90, slots: { default: 'status' } },
  {
    title: '操作',
    fixed: 'right',
    width: 100,
    resizable: false,
    slots: { default: 'action' },
  },
];
