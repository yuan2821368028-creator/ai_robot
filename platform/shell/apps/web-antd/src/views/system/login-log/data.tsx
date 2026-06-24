import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

export const querySchema = (): VbenFormProps['schema'] => [
  {
    component: 'Input',
    fieldName: 'q',
    label: '关键字',
    componentProps: { placeholder: '用户 ID / IP / 事件' },
  },
];

export const columns: VxeGridProps['columns'] = [
  { type: 'seq', width: 50, title: '#' },
  { field: 'time', title: '时间', minWidth: 170 },
  { field: 'userId', title: '用户 ID', minWidth: 200 },
  { field: 'event', title: '事件', minWidth: 200 },
  { field: 'result', title: '结果', width: 90, slots: { default: 'result' } },
  { field: 'ip', title: 'IP 地址', minWidth: 140 },
  {
    title: '操作',
    fixed: 'right',
    width: 90,
    resizable: false,
    slots: { default: 'action' },
  },
];
