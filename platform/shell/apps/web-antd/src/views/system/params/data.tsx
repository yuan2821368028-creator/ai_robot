import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

export const querySchema = (): VbenFormProps['schema'] => [
  {
    component: 'Input',
    fieldName: 'keyword',
    label: '关键字',
    componentProps: { placeholder: '参数键', allowClear: true },
  },
];

export const columns: VxeGridProps['columns'] = [
  { type: 'seq', width: 50, title: '#' },
  { field: 'key', title: '参数键', minWidth: 280 },
  { field: 'value', title: '参数值', minWidth: 200, showOverflow: true },
  {
    title: '操作',
    fixed: 'right',
    width: 100,
    resizable: false,
    slots: { default: 'action' },
  },
];
