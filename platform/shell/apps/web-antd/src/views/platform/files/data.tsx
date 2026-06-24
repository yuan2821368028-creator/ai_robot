import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

export const fmtSize = (n?: number) =>
  n == null ? '—' : n < 1024 ? `${n} B` : n < 1_048_576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1_048_576).toFixed(1)} MB`;

export const querySchema = (): VbenFormProps['schema'] => [
  {
    component: 'Input',
    fieldName: 'q',
    label: '关键字',
    componentProps: { placeholder: '文件名' },
  },
];

export const columns: VxeGridProps['columns'] = [
  { type: 'seq', width: 50, title: '#' },
  { field: 'filename', title: '文件名', minWidth: 200 },
  {
    field: 'size',
    title: '大小',
    width: 120,
    formatter: ({ cellValue }) => fmtSize(cellValue),
  },
  { field: 'contentType', title: '类型', width: 150, showOverflow: true },
  { field: 'ownerName', title: '上传者', width: 150, slots: { default: 'owner' } },
  { field: 'uploaded', title: '状态', width: 90, slots: { default: 'uploaded' } },
  { field: 'createTime', title: '上传时间', minWidth: 170 },
  {
    title: '操作',
    fixed: 'right',
    width: 130,
    resizable: false,
    slots: { default: 'action' },
  },
];
