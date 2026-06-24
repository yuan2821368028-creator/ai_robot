import type { VxeGridProps } from '#/adapter/vxe-table';

import { Tag } from 'ant-design-vue';

const TYPE_MAP: Record<string, { color: string; text: string }> = {
  catalog: { color: 'blue', text: '目录' },
  menu: { color: 'green', text: '菜单' },
  button: { color: 'orange', text: '按钮' },
};

export const columns: VxeGridProps['columns'] = [
  {
    field: 'title',
    title: '标题',
    treeNode: true,
    minWidth: 220,
  },
  {
    field: 'type',
    title: '类型',
    width: 100,
    slots: {
      default: ({ row }) => {
        const cfg = TYPE_MAP[row.type] ?? { color: 'default', text: row.type };
        return <Tag color={cfg.color}>{cfg.text}</Tag>;
      },
    },
  },
  {
    field: 'permission',
    title: '权限标识',
    minWidth: 200,
  },
  {
    field: 'path',
    title: '路由地址',
    minWidth: 200,
  },
  {
    field: 'source',
    title: '来源',
    width: 130,
    slots: {
      default: ({ row }) => {
        if (row.source === 'manifest') {
          return <Tag color="purple">模块 manifest</Tag>;
        }
        return <span class="text-muted-foreground">平台原生</span>;
      },
    },
  },
];
