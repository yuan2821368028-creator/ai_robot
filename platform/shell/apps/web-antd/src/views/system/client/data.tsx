import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

export const querySchema = (): VbenFormProps['schema'] => [
  {
    component: 'Input',
    fieldName: 'q',
    label: '关键字',
    componentProps: { placeholder: '客户端名称 / ID' },
  },
];

export const columns: VxeGridProps['columns'] = [
  { type: 'seq', width: 50, title: '#' },
  { field: 'name', title: '客户端名称', minWidth: 180 },
  { field: 'id', title: '客户端 ID', minWidth: 220, showOverflow: true },
  { field: 'type', title: '类型', width: 180, slots: { default: 'type' } },
  {
    field: 'isThirdParty',
    title: '第三方',
    width: 90,
    slots: { default: 'thirdParty' },
  },
  {
    field: 'description',
    title: '描述',
    minWidth: 160,
    showOverflow: true,
  },
  {
    field: 'redirectUris',
    title: '回调地址',
    minWidth: 200,
    showOverflow: true,
    formatter: ({ cellValue }: { cellValue: string[] }) =>
      Array.isArray(cellValue) && cellValue.length > 0
        ? cellValue.join(', ')
        : '—',
  },
  {
    title: '操作',
    fixed: 'right',
    width: 80,
    resizable: false,
    slots: { default: 'action' },
  },
];
