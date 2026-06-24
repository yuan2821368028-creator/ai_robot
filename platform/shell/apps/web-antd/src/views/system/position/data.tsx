import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

export const querySchema = (): VbenFormProps['schema'] => [
  {
    component: 'Input',
    fieldName: 'name',
    label: '岗位名称',
    componentProps: { placeholder: '请输入岗位名称', allowClear: true },
  },
  {
    component: 'Input',
    fieldName: 'code',
    label: '岗位编码',
    componentProps: { placeholder: '请输入岗位编码', allowClear: true },
  },
  {
    component: 'Select',
    fieldName: 'status',
    label: '状态',
    componentProps: {
      allowClear: true,
      options: [
        { label: '启用', value: 'active' },
        { label: '禁用', value: 'disabled' },
      ],
    },
  },
];

export const columns: VxeGridProps['columns'] = [
  { type: 'seq', width: 50, title: '#' },
  { field: 'name', title: '岗位名称', minWidth: 160 },
  { field: 'code', title: '岗位编码', minWidth: 160 },
  { field: 'memberCount', title: '在岗人数', width: 100, align: 'center' },
  { field: 'sort', title: '显示顺序', width: 90 },
  {
    field: 'status',
    title: '状态',
    width: 90,
    slots: { default: 'status' },
  },
  { field: 'remark', title: '备注', minWidth: 160 },
  { field: 'createTime', title: '创建时间', minWidth: 170 },
  {
    title: '操作',
    fixed: 'right',
    width: 150,
    resizable: false,
    slots: { default: 'action' },
  },
];
