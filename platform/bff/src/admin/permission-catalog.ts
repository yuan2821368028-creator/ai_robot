/**
 * 平台权限目录（代码/契约驱动，非 DB——与"菜单 manifest 单一来源"一致）。
 * 结构：目录 → 菜单 → 按钮(perm)。供角色分配的"菜单+按钮权限树"渲染。
 * 业务模块的权限由各自 module.manifest 贡献，运行期与本目录合并。
 * 权限标识规范：{module}:{resource}:{action}，如 system:user:add。
 */
export interface PermNode {
  key: string; // 唯一标识：目录/菜单用路径，按钮用 perm
  title: string;
  type: "catalog" | "menu" | "button";
  perm?: string; // 按钮的权限标识；菜单可留空
  children?: PermNode[];
}

const crud = (res: string, label: string, extra: { a: string; t: string }[] = []): PermNode => ({
  key: res,
  title: label,
  type: "menu",
  children: [
    { key: `${res}:query`, title: `${label}查询`, type: "button", perm: `${res}:query` },
    { key: `${res}:add`, title: `${label}新增`, type: "button", perm: `${res}:add` },
    { key: `${res}:edit`, title: `${label}修改`, type: "button", perm: `${res}:edit` },
    { key: `${res}:remove`, title: `${label}删除`, type: "button", perm: `${res}:remove` },
    ...extra.map((e) => ({ key: `${res}:${e.a}`, title: e.t, type: "button" as const, perm: `${res}:${e.a}` })),
  ],
});

/** 平台原生（系统管理 + 平台服务）权限目录。 */
export const PLATFORM_PERMISSION_CATALOG: PermNode[] = [
  {
    key: "system",
    title: "系统管理",
    type: "catalog",
    children: [
      crud("system:user", "用户", [
        { a: "import", t: "用户导入" },
        { a: "export", t: "用户导出" },
        { a: "resetPwd", t: "重置密码" },
        { a: "assignRole", t: "分配角色" },
      ]),
      crud("system:role", "角色", [{ a: "assignPerm", t: "分配权限" }]),
      crud("system:dept", "部门"),
      crud("system:post", "岗位", [{ a: "export", t: "岗位导出" }]),
      crud("system:dict", "字典", [{ a: "export", t: "字典导出" }]),
      { key: "system:menu", title: "菜单查看", type: "button", perm: "system:menu:query" },
      {
        key: "system:config",
        title: "参数设置",
        type: "menu",
        children: [
          { key: "system:config:query", title: "参数查询", type: "button", perm: "system:config:query" },
          { key: "system:config:edit", title: "参数修改", type: "button", perm: "system:config:edit" },
        ],
      },
      crud("system:notice", "公告"),
      { key: "system:logininfor", title: "登录日志查看", type: "button", perm: "system:logininfor:query" },
      { key: "system:client", title: "客户端查看", type: "button", perm: "system:client:query" },
    ],
  },
  {
    key: "platform",
    title: "平台服务",
    type: "catalog",
    children: [
      {
        key: "platform:approval",
        title: "审批中心",
        type: "menu",
        children: [
          { key: "platform:approval:query", title: "审批查询", type: "button", perm: "platform:approval:query" },
          { key: "platform:approval:start", title: "发起审批", type: "button", perm: "platform:approval:start" },
          { key: "platform:approval:audit", title: "审批/驳回", type: "button", perm: "platform:approval:audit" },
        ],
      },
      {
        key: "platform:file",
        title: "文件管理",
        type: "menu",
        children: [
          { key: "platform:file:query", title: "文件查询", type: "button", perm: "platform:file:query" },
          { key: "platform:file:upload", title: "文件上传", type: "button", perm: "platform:file:upload" },
          { key: "platform:file:download", title: "文件下载", type: "button", perm: "platform:file:download" },
          { key: "platform:file:delete", title: "文件删除", type: "button", perm: "platform:file:delete" },
        ],
      },
      { key: "platform:notify", title: "通知中心查看", type: "button", perm: "platform:notify:query" },
      { key: "platform:audit", title: "审计日志查看", type: "button", perm: "platform:audit:query" },
    ],
  },
  {
    key: "monitor",
    title: "系统监控",
    type: "catalog",
    children: [
      { key: "monitor:online", title: "在线用户查看", type: "button", perm: "monitor:online:query" },
      { key: "monitor:cache", title: "缓存监控查看", type: "button", perm: "monitor:cache:query" },
      { key: "monitor:events", title: "事件总线查看", type: "button", perm: "monitor:events:query" },
    ],
  },
];
