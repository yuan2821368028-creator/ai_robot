import type { ModuleManifest } from "@platform/contracts";

/**
 * __MODULE_NAME__ 模块契约声明。
 * 平台读取本文件自动装配：门户菜单/路由、Casbin 权限、事件总线、AI 网关 MCP 聚合、CLI。
 * 详见 docs/module-manifest-spec.md。
 */
export const manifest: ModuleManifest = {
  id: "__MODULE_ID__",
  name: "__MODULE_NAME__",
  version: "0.1.0",
  domain: "__DOMAIN__",
  description: "__MODULE_NAME__ 模块（由 gen:module 生成，待填充）",
  dbSchema: "__DB_SCHEMA__",
  featureFlag: "module.__MODULE_ID__",

  frontend: {
    remoteName: "__MODULE_CAMEL__",
    remoteEntry: "http://localhost:0/modules/__MODULE_ID__/remoteEntry.js",
    basePath: "/__MODULE_ID__",
    menu: [
      {
        key: "__MODULE_CAMEL__-items",
        title: "__MODULE_NAME__",
        path: "/__MODULE_ID__/items",
        requires: ["__MODULE_ID__:item:read"],
      },
    ],
  },

  permissions: [
    {
      resource: "__MODULE_ID__:item",
      actions: ["read", "create", "update", "delete"],
      dataScopes: ["department", "tenant"],
      description: "__MODULE_NAME__ 主数据",
    },
  ],

  events: {
    publishes: [
      {
        name: "__MODULE_ID__.item.created",
        schemaRef: "ItemCreatedV1",
        description: "__MODULE_NAME__ 条目已创建",
      },
    ],
    subscribes: [],
  },

  capabilities: [
    {
      id: "listItems",
      description: "查询 __MODULE_NAME__ 列表（支持关键字过滤）",
      requires: "__MODULE_ID__:item:read",
      sideEffect: "read",
    },
    {
      id: "createItem",
      description: "创建一条 __MODULE_NAME__ 记录",
      requires: "__MODULE_ID__:item:create",
      sideEffect: "write",
    },
  ],

  mcpTools: [
    {
      name: "__MODULE_ID__.listItems",
      capability: "listItems",
      inputSchemaRef: "ListItemsInput",
      outputSchemaRef: "ListItemsOutput",
      description: "查询 __MODULE_NAME__ 列表，可按关键字过滤；只读，供 Agent 自由调用",
    },
    {
      name: "__MODULE_ID__.createItem",
      capability: "createItem",
      inputSchemaRef: "CreateItemInput",
      outputSchemaRef: "Item",
      description: "创建一条 __MODULE_NAME__ 记录（写操作，需留痕）",
    },
  ],

  cliCommands: [
    {
      command: "__MODULE_ID__ list",
      capability: "listItems",
      args: [{ name: "keyword", required: false, description: "关键字过滤" }],
      description: "命令行查询 __MODULE_NAME__ 列表",
    },
    {
      command: "__MODULE_ID__ create",
      capability: "createItem",
      args: [{ name: "name", required: true, description: "名称" }],
      description: "命令行创建 __MODULE_NAME__ 记录",
    },
  ],

  dependencies: [],

  meta: {
    owner: "workstream-__MODULE_ID__",
    healthCheck: "/__MODULE_ID__/health",
    repoPath: "modules/__MODULE_ID__",
  },
};

export default manifest;
