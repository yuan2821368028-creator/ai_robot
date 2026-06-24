import { z } from "zod";

/**
 * module.manifest 契约规范 v1.0 的运行时校验（zod）。
 * TS 类型由本 schema 推断（见 index.ts），保证"类型与校验单一来源"。
 */

const KEBAB = /^[a-z][a-z0-9-]*$/;
const SEMVER = /^\d+\.\d+\.\d+([-+].+)?$/;

export const DomainEnum = z.enum([
  "crm-pms",
  "supply-chain",
  "mes-aps",
  "fsm",
  "iot-fleet",
  "hr",
  "medical", // 联睿医疗：组织、权限、审计等医疗项目底座
  "integration", // 外部系统接入：HIS/LIS/PACS/EMR/SSO 等连接器框架
  "ai-assist", // AI 辅助底座：文档、制度、流程助手，不承载诊疗决策
  "geo", // EngineSeen：GEO/LLM 可见度产品线（待迁出 starter）
  "demo", // 脚手架示例模块专用（不放入 gen:module 可选域，仅让自带 demo 通过校验）
]);

export const MenuItemSchema: z.ZodType<MenuItem> = z.lazy(() =>
  z.object({
    key: z.string().min(1),
    title: z.string().min(1),
    icon: z.string().optional(),
    path: z.string().startsWith("/"),
    requires: z.array(z.string()).optional(),
    children: z.array(MenuItemSchema).optional(),
  }),
);
export interface MenuItem {
  key: string;
  title: string;
  icon?: string;
  path: string;
  requires?: string[];
  children?: MenuItem[];
}

export const FrontendSpecSchema = z.object({
  remoteName: z.string().min(1),
  remoteEntry: z.string().min(1),
  basePath: z.string().startsWith("/"),
  menu: z.array(MenuItemSchema),
});

export const PermissionResourceSchema = z.object({
  resource: z.string().regex(/^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/, "须为 {id}:{resource}"),
  actions: z.array(z.string().min(1)).min(1),
  dataScopes: z.array(z.string().min(1)).optional(),
  description: z.string().optional(),
});

export const EventDefSchema = z.object({
  name: z.string().regex(/^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/, "须为 {id}.{aggregate}.{action}"),
  schemaRef: z.string().min(1),
  description: z.string().optional(),
});

export const EventSubscriptionSchema = z.object({
  name: z.string().min(1),
  handler: z.string().min(1),
  /**
   * 上游发布者尚未落地（平台外系统 / 未来模块）。
   * 标记后契约校验不再因「订阅无发布者」判错，但仍登记为「待接」可见。
   */
  external: z.boolean().optional(),
});

export const EventSpecSchema = z.object({
  publishes: z.array(EventDefSchema).default([]),
  subscribes: z.array(EventSubscriptionSchema).default([]),
});

export const SideEffect = z.enum(["read", "write", "dangerous"]);

export const CapabilitySchema = z.object({
  id: z.string().regex(/^[a-z][a-zA-Z0-9]*$/, "camelCase"),
  description: z.string().min(1),
  requires: z.string().min(1),
  sideEffect: SideEffect,
});

export const McpToolSchema = z.object({
  name: z.string().min(1),
  capability: z.string().min(1),
  inputSchemaRef: z.string().min(1),
  outputSchemaRef: z.string().min(1),
  description: z.string().min(8, "MCP 工具描述需面向模型、足够清晰"),
});

export const CliCommandSchema = z.object({
  command: z.string().min(1),
  capability: z.string().min(1),
  args: z
    .array(
      z.object({
        name: z.string().min(1),
        required: z.boolean(),
        description: z.string().min(1),
      }),
    )
    .default([]),
  description: z.string().min(1),
});

export const ModuleDependencySchema = z.object({
  module: z.string().min(1),
  apis: z.array(z.string()).optional(),
  events: z.array(z.string()).optional(),
});

/** 定时任务：平台 cron 宿主按 cron 表达式调用模块 capability(以 service 身份)。 */
export const ScheduleSpecSchema = z.object({
  capability: z.string().min(1),
  cron: z.string().min(1, "5 段 cron 表达式，如 '0 8 * * 1'"),
  description: z.string().min(1),
});

export const ModuleMetaSchema = z.object({
  owner: z.string().min(1),
  healthCheck: z.string().startsWith("/"),
  repoPath: z.string().min(1),
});

/**
 * 角色授权声明：把"某业务角色应拥有本模块哪些权限"收回 manifest，
 * 由平台启动期装配器幂等写入 role_permission（取代各模块迁移直写底座表）。
 * grant 里的权限 key 必须是本模块 permissions 声明过的（闭环校验）。
 */
export const RoleBindingSchema = z.object({
  role: z.string().min(1),
  grant: z.array(z.string().min(1)).min(1),
});

export const ModuleManifestSchema = z
  .object({
    id: z.string().regex(KEBAB, "kebab-case"),
    name: z.string().min(1),
    version: z.string().regex(SEMVER, "语义化版本"),
    domain: DomainEnum,
    description: z.string().min(1),
    dbSchema: z.string().regex(/^[a-z][a-z0-9_]*$/, "snake_case"),
    featureFlag: z.string().min(1),
    frontend: FrontendSpecSchema,
    permissions: z.array(PermissionResourceSchema).default([]),
    roleBindings: z.array(RoleBindingSchema).default([]),
    events: EventSpecSchema,
    capabilities: z.array(CapabilitySchema).min(1),
    mcpTools: z.array(McpToolSchema).min(1, "Agent-Native 强制：至少 1 个 MCP 工具"),
    cliCommands: z.array(CliCommandSchema).min(1, "Agent-Native 强制：至少 1 个 CLI 命令"),
    schedules: z.array(ScheduleSpecSchema).default([]),
    dependencies: z.array(ModuleDependencySchema).optional(),
    meta: ModuleMetaSchema,
  })
  .superRefine((m, ctx) => {
    const capIds = new Set(m.capabilities.map((c) => c.id));
    const permKeys = new Set(
      m.permissions.flatMap((p) => p.actions.map((a) => `${p.resource}:${a}`)),
    );

    // 三面同源：mcp/cli 的 capability 必须存在
    for (const t of m.mcpTools) {
      if (!capIds.has(t.capability)) {
        ctx.addIssue({ code: "custom", message: `MCP 工具 ${t.name} 绑定了不存在的 capability: ${t.capability}` });
      }
    }
    for (const c of m.cliCommands) {
      if (!capIds.has(c.capability)) {
        ctx.addIssue({ code: "custom", message: `CLI 命令 ${c.command} 绑定了不存在的 capability: ${c.capability}` });
      }
    }
    for (const s of m.schedules ?? []) {
      if (!capIds.has(s.capability)) {
        ctx.addIssue({ code: "custom", message: `定时任务绑定了不存在的 capability: ${s.capability}` });
      }
    }

    // 权限闭环：capability.requires / menu.requires 必须能在本模块 permissions 中解析
    for (const cap of m.capabilities) {
      if (!permKeys.has(cap.requires)) {
        ctx.addIssue({ code: "custom", message: `capability ${cap.id} 的权限 ${cap.requires} 未在 permissions 声明` });
      }
    }
    const walkMenu = (items: MenuItem[]) => {
      for (const it of items) {
        for (const r of it.requires ?? []) {
          if (!permKeys.has(r)) {
            ctx.addIssue({ code: "custom", message: `菜单 ${it.key} 的权限 ${r} 未在 permissions 声明` });
          }
        }
        if (it.children) walkMenu(it.children);
      }
    };
    walkMenu(m.frontend.menu);

    // 角色授权闭环：roleBindings.grant 的每个权限 key 必须在本模块 permissions 声明
    for (const rb of m.roleBindings ?? []) {
      for (const g of rb.grant) {
        if (!permKeys.has(g)) {
          ctx.addIssue({ code: "custom", message: `roleBindings 给角色 ${rb.role} 授的权限 ${g} 未在 permissions 声明` });
        }
      }
    }

    // 前缀约定：basePath 与权限 resource 须以 module id 开头
    if (!m.frontend.basePath.startsWith(`/${m.id}`)) {
      ctx.addIssue({ code: "custom", message: `frontend.basePath 须以 /${m.id} 前缀` });
    }
    for (const p of m.permissions) {
      if (!p.resource.startsWith(`${m.id}:`)) {
        ctx.addIssue({ code: "custom", message: `权限资源 ${p.resource} 须以 ${m.id}: 前缀` });
      }
    }
  });
