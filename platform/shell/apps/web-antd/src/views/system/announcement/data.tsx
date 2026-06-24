import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

import { Tag } from 'ant-design-vue';

const LEVEL: Record<string, { color: string; text: string }> = {
  info: { color: 'blue', text: '通知' },
  warning: { color: 'orange', text: '提醒' },
  important: { color: 'red', text: '重要' },
};

export const querySchema = (): VbenFormProps['schema'] => [
  {
    component: 'Input',
    fieldName: 'title',
    label: '标题',
    componentProps: { placeholder: '请输入标题关键字' },
  },
  {
    component: 'Select',
    fieldName: 'level',
    label: '级别',
    componentProps: {
      allowClear: true,
      options: [
        { label: '通知', value: 'info' },
        { label: '提醒', value: 'warning' },
        { label: '重要', value: 'important' },
      ],
    },
  },
  {
    component: 'Select',
    fieldName: 'status',
    label: '状态',
    componentProps: {
      allowClear: true,
      options: [
        { label: '已发布', value: 'published' },
        { label: '草稿', value: 'draft' },
      ],
    },
  },
];

export const columns: VxeGridProps['columns'] = [
  { type: 'seq', width: 50, title: '#' },
  { field: 'title', title: '标题', minWidth: 200 },
  {
    field: 'level',
    title: '级别',
    width: 100,
    slots: {
      default: ({ row }) => {
        const cfg = LEVEL[row.level];
        return [<Tag color={cfg?.color}>{cfg?.text ?? row.level}</Tag>];
      },
    },
  },
  {
    field: 'status',
    title: '状态',
    width: 100,
    slots: {
      default: ({ row }) => {
        const isPublished = row.status === 'published';
        return [
          <Tag color={isPublished ? 'green' : 'default'}>
            {isPublished ? '已发布' : '草稿'}
          </Tag>,
        ];
      },
    },
  },
  { field: 'createTime', title: '发布时间', minWidth: 180 },
  {
    title: '操作',
    fixed: 'right',
    width: 130,
    resizable: false,
    slots: { default: 'action' },
  },
];
