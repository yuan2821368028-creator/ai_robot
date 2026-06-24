import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

function fmtTime(ms?: number) {
  if (!ms) return '—';
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

export const querySchema: VbenFormProps['schema'] = [
  { component: 'Input', fieldName: 'account', label: '账号' },
  { component: 'Input', fieldName: 'ip', label: 'IP' },
];

export const columns: VxeGridProps['columns'] = [
  { type: 'seq', width: 50, title: '#' },
  { field: 'sub', title: '会话标识', minWidth: 200 },
  { field: 'name', title: '姓名', width: 140 },
  { field: 'roles', title: '角色', minWidth: 140, slots: { default: 'roles' } },
  { field: 'ip', title: 'IP 地址', width: 150 },
  {
    field: 'loginAt',
    title: '登录时间',
    width: 170,
    formatter: ({ cellValue }) => fmtTime(cellValue),
  },
  {
    field: 'lastAt',
    title: '最近活跃',
    width: 170,
    formatter: ({ cellValue }) => fmtTime(cellValue),
  },
  {
    title: '操作',
    fixed: 'right',
    width: 100,
    resizable: false,
    slots: { default: 'action' },
  },
];
