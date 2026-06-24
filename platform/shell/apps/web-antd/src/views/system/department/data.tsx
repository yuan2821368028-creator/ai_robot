import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Tag } from 'ant-design-vue';

export const querySchema = (): VbenFormProps['schema'] => [
  {
    component: 'Input',
    fieldName: 'name',
    label: '部门名称',
    componentProps: { placeholder: '请输入部门名称', allowClear: true },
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
  {
    field: 'name',
    title: '部门名称',
    treeNode: true,
    minWidth: 200,
  },
  {
    field: 'userCount',
    title: '人数',
    width: 90,
  },
  {
    field: 'status',
    title: '状态',
    width: 100,
    slots: {
      default: ({ row }) => {
        const active = row.status === 'active';
        return <Tag color={active ? 'green' : 'default'}>{active ? '启用' : '禁用'}</Tag>;
      },
    },
  },
  {
    field: 'createTime',
    title: '创建时间',
    minWidth: 170,
  },
  {
    field: 'remark',
    title: '备注',
    minWidth: 160,
  },
  {
    title: '操作',
    fixed: 'right',
    width: 200,
    resizable: false,
    slots: { default: 'action' },
  },
];
