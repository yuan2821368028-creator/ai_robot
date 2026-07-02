import type { RouteRecordStringComponent } from '@vben/types';

import { bffGet } from '#/api/bff';

interface BffMenuItem {
  key: string;
  title: string;
  path: string;
  icon?: string;
  requires?: string[];
  children?: BffMenuItem[];
}
interface BffModule {
  id: string;
  name: string;
  domain: string;
  basePath: string;
  remoteName: string;
  remoteEntry: string;
  featureFlag: string;
  menu: BffMenuItem[];
}

const slug = (s: string) => s.replace(/[^a-zA-Z0-9]+/g, '_');

/** 按权限过滤菜单（requires 任一命中即可见；空则登录可见）。父节点子项全空则剔除。 */
function filterByPerms(items: BffMenuItem[], perms: Set<string>): BffMenuItem[] {
  return items
    .map((it) => ({
      ...it,
      children: it.children ? filterByPerms(it.children, perms) : undefined,
    }))
    .filter((it) => {
      const selfOk = !it.requires || it.requires.some((r) => perms.has(r));
      const hasKids = (it.children?.length ?? 0) > 0;
      return selfOk || hasKids;
    });
}

/**
 * 业务模块的菜单项 → Vben 路由。
 * - remoteEntry 为占位（localhost:0，MF remote 未跑）时：叶子映射到本地视图 `src/views<path>/index.vue`。
 * - remoteEntry 为真实地址时：叶子交给 _remote/host 运行期加载 MF remote。
 */
function toRoutes(
  mod: BffModule,
  items: BffMenuItem[],
): RouteRecordStringComponent[] {
  const localViews = mod.remoteEntry.includes('localhost:0');
  return items.map((it) => {
    const children = it.children ? toRoutes(mod, it.children) : undefined;
    const leafComponent = localViews ? `${it.path}/index` : '/_remote/host';
    return {
      name: `m_${slug(mod.id)}_${slug(it.key)}`,
      path: it.path,
      component: children?.length ? '' : leafComponent,
      meta: {
        title: it.title,
        icon: it.icon,
        ...(localViews
          ? {}
          : { remoteName: mod.remoteName, remoteEntry: mod.remoteEntry, exposed: './App' }),
      },
      ...(children?.length ? { children } : {}),
    } as RouteRecordStringComponent;
  });
}

/** 平台原生菜单项 → 所需权限（命中 /api/me/permissions 才可见）。admin 通配持有全部。 */
const MENU_PERM: Record<string, string> = {
  '/system/user': 'system:user:query',
  '/system/role': 'system:role:query',
  '/system/menu': 'system:menu:query',
  '/system/department': 'system:dept:query',
  '/system/position': 'system:post:query',
  '/system/dict': 'system:dict:query',
  '/system/params': 'system:config:query',
  '/system/announcement': 'system:notice:query',
  '/system/login-log': 'system:logininfor:query',
  '/system/client': 'system:client:query',
  '/platform/approval': 'platform:approval:query',
  '/platform/files': 'platform:file:query',
  '/platform/notifications': 'platform:notify:query',
  '/platform/audit': 'platform:audit:query',
  '/monitor/online': 'monitor:online:query',
  '/monitor/cache': 'monitor:cache:query',
  '/monitor/events': 'monitor:events:query',
};

/** 树里第一个叶子的 path（用于父节点 redirect）。 */
function firstLeaf(node: RouteRecordStringComponent): string {
  return node.children?.length ? firstLeaf(node.children[0]!) : node.path;
}

/**
 * 按权限递归门控平台菜单树：叶子按 MENU_PERM 判定可见，
 * 中间分节/分组保留至少一个可见叶子的分支，整支全不可见则剔除。
 */
function gateTree(
  node: RouteRecordStringComponent,
  perms: Set<string>,
): null | RouteRecordStringComponent {
  if (node.children?.length) {
    const kids = node.children
      .map((c) => gateTree(c, perms))
      .filter(Boolean) as RouteRecordStringComponent[];
    if (kids.length === 0) return null;
    // 任何带子节点的节点都重设 redirect 到首个可见叶子：
    // 顶级组直达首个有权限的页面；中间小节（合成路径如 /system/g-org）被直接访问时也不会空白。
    return { ...node, children: kids, redirect: firstLeaf(kids[0]!) };
  }
  const need = MENU_PERM[node.path];
  return !need || perms.has(need) ? node : null;
}

/**
 * 平台菜单 = 工作台 + 各业务模块（按 /api/me/permissions 过滤）。
 * 模块由 /api/modules 下发（已按 feature flag 过滤），前端 remote 运行期动态加载。
 */
export async function getAllMenusApi(): Promise<RouteRecordStringComponent[]> {
  const [modules, perm] = await Promise.all([
    bffGet<BffModule[]>('/modules'),
    bffGet<{ permissions: string[] }>('/me/permissions'),
  ]);
  const perms = new Set(perm.permissions);

  const workspace: RouteRecordStringComponent = {
    name: 'Workspace',
    path: '/workspace',
    component: 'BasicLayout',
    redirect: '/wecom-bot/groups',
    meta: { title: '工作台', icon: 'lucide:layout-dashboard', order: 0, hideInMenu: true },
    children: [
      {
        // 个人中心：注册路由但不在菜单显示（从用户下拉进入）
        name: 'Profile',
        path: '/profile',
        component: '/_core/profile/index',
        meta: { title: '个人中心', hideInMenu: true },
      },
    ],
  } as RouteRecordStringComponent;

  // 我的待办（跨模块聚合，免平台权限——数据全是"我的"）。入口是侧边栏顶部「待办」按钮
  // （layouts/basic.vue，带角标），故此处 hideInMenu 只注册路由、不在菜单重复出现。
  const todo: RouteRecordStringComponent = {
    name: 'TodoCenter',
    path: '/todo',
    component: 'BasicLayout',
    redirect: '/todo/index',
    meta: { title: '待办', icon: 'lucide:check-check', order: 1, hideInMenu: true },
    children: [
      {
        name: 'TodoIndex',
        path: '/todo/index',
        component: '/todo/index',
        meta: { title: '我的待办', icon: 'lucide:check-check', hideInMenu: true },
      },
    ],
  } as RouteRecordStringComponent;

  // 系统管理（平台原生页面）：三组（系统管理/平台服务/系统监控）合并为单一顶级组，
  // 内部按职能分 4 小节。中间小节节点 component 留空走穿透渲染，叶子 path 保持不变。
  // 权限门控见 gateTree（按叶子 MENU_PERM 递归裁剪空分支）。
  const section = (
    name: string,
    path: string,
    title: string,
    icon: string,
    children: RouteRecordStringComponent[],
  ): RouteRecordStringComponent =>
    ({ name, path, component: '', meta: { title, icon }, children }) as RouteRecordStringComponent;

  const system: RouteRecordStringComponent = {
    name: 'System',
    path: '/system',
    component: 'BasicLayout',
    redirect: '/system/user',
    meta: { title: '系统管理', icon: 'lucide:settings', order: 90, hideInMenu: true },
    children: [
      section('SysGroupOrg', '/system/g-org', '组织与权限', 'lucide:users-round', [
        {
          name: 'SystemUser',
          path: '/system/user',
          component: '/system/user/index',
          meta: { title: '用户管理', icon: 'lucide:users' },
        },
        {
          name: 'SystemRole',
          path: '/system/role',
          component: '/system/role/index',
          meta: { title: '角色管理', icon: 'lucide:user-cog' },
        },
        {
          name: 'SystemDepartment',
          path: '/system/department',
          component: '/system/department/index',
          meta: { title: '部门管理', icon: 'lucide:network' },
        },
        {
          name: 'SystemPosition',
          path: '/system/position',
          component: '/system/position/index',
          meta: { title: '岗位管理', icon: 'lucide:briefcase' },
        },
        {
          name: 'SystemMenu',
          path: '/system/menu',
          component: '/system/menu/index',
          meta: { title: '菜单管理', icon: 'lucide:menu' },
        },
        {
          name: 'SystemClient',
          path: '/system/client',
          component: '/system/client/index',
          meta: { title: '客户端管理', icon: 'lucide:monitor-smartphone' },
        },
      ] as RouteRecordStringComponent[]),
      section('SysGroupConfig', '/system/g-config', '基础配置', 'lucide:sliders-horizontal', [
        {
          name: 'SystemDict',
          path: '/system/dict',
          component: '/system/dict/index',
          meta: { title: '字典管理', icon: 'lucide:book-a' },
        },
        {
          name: 'SystemParams',
          path: '/system/params',
          component: '/system/params/index',
          meta: { title: '参数设置', icon: 'lucide:sliders-horizontal' },
        },
        {
          name: 'SystemAnnouncement',
          path: '/system/announcement',
          component: '/system/announcement/index',
          meta: { title: '通知公告', icon: 'lucide:megaphone' },
        },
      ] as RouteRecordStringComponent[]),
      section('SysGroupPlatform', '/system/g-platform', '平台服务', 'lucide:layers', [
        {
          name: 'PlatformApproval',
          path: '/platform/approval',
          component: '/platform/approval/index',
          meta: { title: '审批中心', icon: 'lucide:check-check' },
        },
        {
          name: 'PlatformFiles',
          path: '/platform/files',
          component: '/platform/files/index',
          meta: { title: '文件管理', icon: 'lucide:folder' },
        },
        {
          name: 'PlatformNotifications',
          path: '/platform/notifications',
          component: '/platform/notifications/index',
          meta: { title: '通知中心', icon: 'lucide:bell-ring' },
        },
      ] as RouteRecordStringComponent[]),
      section('SysGroupOps', '/system/g-ops', '日志与监控', 'lucide:activity', [
        {
          name: 'SystemLoginLog',
          path: '/system/login-log',
          component: '/system/login-log/index',
          meta: { title: '登录日志', icon: 'lucide:log-in' },
        },
        {
          name: 'PlatformAudit',
          path: '/platform/audit',
          component: '/platform/audit/index',
          meta: { title: '审计日志', icon: 'lucide:scroll-text' },
        },
        {
          name: 'MonitorOnline',
          path: '/monitor/online',
          component: '/monitor/online/index',
          meta: { title: '在线用户', icon: 'lucide:user-round-check' },
        },
        {
          name: 'MonitorCache',
          path: '/monitor/cache',
          component: '/monitor/cache/index',
          meta: { title: '缓存监控', icon: 'lucide:database' },
        },
        {
          name: 'MonitorEvents',
          path: '/monitor/events',
          component: '/monitor/events/index',
          meta: { title: '事件总线', icon: 'lucide:radio' },
        },
      ] as RouteRecordStringComponent[]),
    ],
  } as RouteRecordStringComponent;

  // 企微机器人管理(平台原生页面，bff 直连 /api/wb/*)。免权限门控，登录即可见。
  const wecomBot: RouteRecordStringComponent = {
    name: 'WecomBot',
    path: '/wecom-bot',
    component: 'BasicLayout',
    redirect: '/wecom-bot/groups',
    meta: { title: '企微机器人', icon: 'lucide:bot-message-square', order: 2 },
    children: [
      {
        name: 'WecomBotGroups',
        path: '/wecom-bot/groups',
        component: '/wecom-bot/groups/index',
        meta: { title: '群管理', icon: 'lucide:users' },
      },
      {
        name: 'WecomBotMcp',
        path: '/wecom-bot/mcp',
        component: '/wecom-bot/mcp/index',
        meta: { title: 'MCP 服务器', icon: 'lucide:plug' },
      },
      {
        name: 'WecomBotAibot',
        path: '/wecom-bot/aibot',
        component: '/wecom-bot/aibot/index',
        meta: { title: '智能机器人', icon: 'lucide:plug-zap' },
      },
      {
        name: 'WecomBotTasks',
        path: '/wecom-bot/tasks',
        component: '/wecom-bot/tasks/index',
        meta: { title: '定时任务', icon: 'lucide:clock' },
      },
      {
        name: 'WecomBotReports',
        path: '/wecom-bot/reports',
        component: '/wecom-bot/reports/index',
        meta: { title: '日报查看', icon: 'lucide:file-text' },
      },
      {
        name: 'WecomBotFeedback',
        path: '/wecom-bot/feedback',
        component: '/wecom-bot/feedback/index',
        meta: { title: '反馈记录', icon: 'lucide:message-square-warning' },
      },
      { name: 'WbSetLlm', path: '/wecom-bot/settings/llm', component: '/wecom-bot/settings/index', meta: { title: 'LLM', icon: 'lucide:sparkles' } },
      { name: 'WbSetDecrypt', path: '/wecom-bot/settings/decrypt', component: '/wecom-bot/settings/index', meta: { title: '企微解密', icon: 'lucide:key-round' } },
      { name: 'WbSetGlobal', path: '/wecom-bot/settings/global', component: '/wecom-bot/settings/index', meta: { title: '全局', icon: 'lucide:globe' } },
      { name: 'WbSetRate', path: '/wecom-bot/settings/rate', component: '/wecom-bot/settings/index', meta: { title: '限流与长消息', icon: 'lucide:gauge' } },
      { name: 'WbSetSafety', path: '/wecom-bot/settings/safety', component: '/wecom-bot/settings/index', meta: { title: '内容安全与联网', icon: 'lucide:shield' } },
      { name: 'WbSetAgent', path: '/wecom-bot/settings/agent', component: '/wecom-bot/settings/index', meta: { title: 'Agent', icon: 'lucide:bot' } },
      { name: 'WbSetAdvanced', path: '/wecom-bot/settings/advanced', component: '/wecom-bot/settings/index', meta: { title: '进阶', icon: 'lucide:sliders-horizontal' } },
      { name: 'WbSetM2m', path: '/wecom-bot/settings/m2m', component: '/wecom-bot/settings/index', meta: { title: 'ERP 服务账号', icon: 'lucide:key-square' } },
    ],
  } as RouteRecordStringComponent;

  const moduleRoutes: RouteRecordStringComponent[] = [];
  modules.forEach((mod, i) => {
    if (mod.id === 'wecom-bot') return; // 已由上面的静态 wecomBot 菜单提供，避免重复
    const visible = filterByPerms(mod.menu, perms);
    if (visible.length === 0) return;
    const children = toRoutes(mod, visible);
    moduleRoutes.push({
      name: `mod_${slug(mod.id)}`,
      path: mod.basePath,
      component: 'BasicLayout',
      redirect: children[0]?.path,
      meta: { title: mod.name, order: i + 1, icon: 'lucide:box' },
      children,
    } as RouteRecordStringComponent);
  });

  return [
    workspace,
    todo,
    wecomBot,
    ...moduleRoutes,
    gateTree(system, perms),
  ].filter(Boolean) as RouteRecordStringComponent[];
}
