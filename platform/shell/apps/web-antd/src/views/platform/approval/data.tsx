import type { VbenFormProps } from '#/adapter/form';
import type { VxeGridProps } from '#/adapter/vxe-table';

export const STATE_TAG: Record<string, { color: string; text: string }> = {
  pending: { color: 'gold', text: '审批中' },
  approved: { color: 'green', text: '已通过' },
  rejected: { color: 'red', text: '已驳回' },
};

export const TASK_STATE_TAG: Record<string, { color: string; text: string }> = {
  pending: { color: 'gold', text: '待审批' },
  approved: { color: 'green', text: '已通过' },
  rejected: { color: 'red', text: '已驳回' },
  skipped: { color: 'default', text: '已跳过' },
};

export const APPROVER_TYPE_OPTIONS = [
  { label: '部门负责人', value: 'dept_manager' },
  { label: '指定角色', value: 'role' },
  { label: '指定人员', value: 'user' },
  { label: '发起人本人', value: 'initiator' },
];

export const APPROVER_TYPE_TEXT: Record<string, string> = {
  dept_manager: '部门负责人',
  role: '角色',
  user: '指定人',
  initiator: '发起人',
};

export const MODE_OPTIONS = [
  { label: '单人审批', value: 'single' },
  { label: '或签（任一通过）', value: 'any' },
  { label: '会签（全部通过）', value: 'all' },
];

export const MODE_TEXT: Record<string, string> = {
  single: '单人',
  any: '或签',
  all: '会签',
};

export const querySchema = (): VbenFormProps['schema'] => [
  {
    component: 'Select',
    fieldName: 'scope',
    label: '范围',
    defaultValue: 'todo',
    componentProps: {
      allowClear: false,
      options: [
        { label: '待我审批', value: 'todo' },
        { label: '我发起的', value: 'initiated' },
        { label: '全部', value: 'all' },
      ],
    },
  },
];

export const columns: VxeGridProps['columns'] = [
  { type: 'seq', width: 50, title: '#' },
  { field: 'title', title: '标题', minWidth: 220 },
  { field: 'flow', title: '流程', width: 130 },
  { field: 'initiatorName', title: '发起人', width: 130 },
  { field: 'state', title: '状态 / 当前节点', minWidth: 150, slots: { default: 'state' } },
  { field: 'createTime', title: '时间', width: 170 },
  {
    title: '操作',
    fixed: 'right',
    width: 150,
    resizable: false,
    slots: { default: 'action' },
  },
];
