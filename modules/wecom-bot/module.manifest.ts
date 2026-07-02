import type { ModuleManifest } from "@platform/contracts";

/**
 * 企微机器人模块契约。
 * 一核三面:本地 DB 解密读消息 → Agent/MCP 编排 → Webhook 回写群;后台管理群/MCP 授权/人设/定时任务/日报。
 * 解密=读(本地 wxsqlite),发送=企微群机器人 Webhook;模块只在自己的 wecom_bot schema 下读写,不跨 schema。
 * 详见 docs/module-manifest-spec.md。骨架阶段:core 方法 body 抛 TODO,逻辑由后续并行 agent 填。
 */
export const manifest: ModuleManifest = {
  id: "wecom-bot",
  name: "企微机器人",
  version: "0.1.0",
  domain: "integration",
  description: "企业微信群机器人:本地 DB 解密读消息、Webhook 入站/回写、Agent/MCP 编排、群人设、定时日报",
  dbSchema: "wecom_bot",
  featureFlag: "module.wecom-bot",

  frontend: {
    remoteName: "wecom-bot",
    remoteEntry: "http://localhost:0/modules/wecom-bot/remoteEntry.js",
    basePath: "/wecom-bot",
    // 后台页面待实现。声明菜单但暂不挂 requires,以免前端注册到不存在的组件报 "route component is invalid"。
    // 各页面对应路由实现后,可按需给菜单项加 requires(权限 key 须在下方 permissions 闭环)。
    menu: [
      { key: "groups", title: "群管理", icon: "lucide:users", path: "/wecom-bot/groups" },
      { key: "mcp", title: "MCP 授权", icon: "lucide:plug", path: "/wecom-bot/mcp" },
      { key: "persona", title: "人设", icon: "lucide:bot", path: "/wecom-bot/persona" },
      { key: "tasks", title: "定时任务", icon: "lucide:clock", path: "/wecom-bot/tasks" },
      { key: "reports", title: "日报", icon: "lucide:file-text", path: "/wecom-bot/reports" },
      { key: "feedback", title: "反馈记录", icon: "lucide:message-square-warning", path: "/wecom-bot/feedback" },
    ],
  },

  permissions: [
    {
      resource: "wecom-bot:group",
      actions: ["read", "create", "update", "delete"],
      dataScopes: ["tenant"],
      description: "企微群注册表(查询/注册/改人设知识库回复模式/删除)",
    },
    {
      resource: "wecom-bot:mcp",
      actions: ["read", "create", "update", "delete"],
      dataScopes: ["tenant"],
      description: "MCP server 注册表与每群 MCP 授权白名单",
    },
    {
      resource: "wecom-bot:aibot",
      actions: ["read", "create", "update", "delete"],
      dataScopes: ["tenant"],
      description: "官方智能机器人(长连接)注册表(多实例,各自 BotID/Secret)",
    },
    {
      resource: "wecom-bot:task",
      actions: ["read", "create", "update", "delete"],
      dataScopes: ["tenant"],
      description: "定时任务(日报/MCP 查询/广播)",
    },
    {
      resource: "wecom-bot:settings",
      actions: ["read", "update"],
      dataScopes: ["tenant"],
      description: "模块运行设置(LLM/解密/全局/限流/长消息/内容安全/联网/Agent/进阶)",
    },
    {
      resource: "wecom-bot:feedback",
      actions: ["read", "create"],
      dataScopes: ["tenant"],
      description: "群内 bug / 优化建议反馈记录",
    },
  ],

  roleBindings: [],

  events: {
    publishes: [
      { name: "wecom-bot.message.received", schemaRef: "MessageReceivedV1", description: "轮询到一条新群消息(已解密、统一格式)" },
      { name: "wecom-bot.reply.sent", schemaRef: "ReplySentV1", description: "已通过 Webhook 向群回写一条消息" },
    ],
    // 跨模块订阅:暂无。需要时在 src/events/index.ts 加同名导出,上游未落地时加 external:true。
    subscribes: [],
  },

  capabilities: [
    // --- 群注册表 ---
    { id: "listGroups", description: "查询已注册企微群", requires: "wecom-bot:group:read", sideEffect: "read" },
    { id: "upsertGroup", description: "注册或更新一个企微群(人设/知识库/Webhook/回复模式)", requires: "wecom-bot:group:update", sideEffect: "write" },
    { id: "deleteGroup", description: "删除一个企微群注册", requires: "wecom-bot:group:delete", sideEffect: "write" },
    // --- MCP server 与授权 ---
    { id: "listMcp", description: "查询已注册 MCP server", requires: "wecom-bot:mcp:read", sideEffect: "read" },
    { id: "upsertMcp", description: "注册或更新一个 MCP server", requires: "wecom-bot:mcp:update", sideEffect: "write" },
    { id: "deleteMcp", description: "删除一个 MCP server 注册", requires: "wecom-bot:mcp:delete", sideEffect: "write" },
    { id: "setGroupMcp", description: "设置某群的 MCP 授权白名单", requires: "wecom-bot:mcp:update", sideEffect: "write" },
    { id: "getGroupMcp", description: "查询某群已授权的 MCP server 列表", requires: "wecom-bot:mcp:read", sideEffect: "read" },
    // --- 智能机器人(长连接,多实例) ---
    { id: "listAibots", description: "查询已注册智能机器人", requires: "wecom-bot:aibot:read", sideEffect: "read" },
    { id: "upsertAibot", description: "注册或更新一个智能机器人", requires: "wecom-bot:aibot:update", sideEffect: "write" },
    { id: "deleteAibot", description: "删除一个智能机器人注册", requires: "wecom-bot:aibot:delete", sideEffect: "write" },
    // --- 定时任务 ---
    { id: "listTasks", description: "查询定时任务", requires: "wecom-bot:task:read", sideEffect: "read" },
    { id: "upsertTask", description: "新增或更新一个定时任务", requires: "wecom-bot:task:update", sideEffect: "write" },
    { id: "deleteTask", description: "删除一个定时任务", requires: "wecom-bot:task:delete", sideEffect: "write" },
    // --- 群内反馈 ---
    { id: "submitFeedback", description: "记录群成员提交的 bug / 优化建议反馈", requires: "wecom-bot:feedback:create", sideEffect: "write" },
    { id: "listFeedback", description: "查询群内 bug / 优化建议反馈", requires: "wecom-bot:feedback:read", sideEffect: "read" },
    // --- 即时日报 ---
    { id: "generateReport", description: "为指定群即时生成某日日报", requires: "wecom-bot:group:read", sideEffect: "write" },
    // --- 定时驱动:被 schedules 以 service 身份调用 ---
    { id: "runDailySummaries", description: "扫描启用日报的群,逐群生成并 Webhook 回写日报", requires: "wecom-bot:task:read", sideEffect: "write" },
    // --- 模块运行设置 ---
    { id: "getSettings", description: "读取模块运行设置(机密字段掩码)", requires: "wecom-bot:settings:read", sideEffect: "read" },
    { id: "updateSettings", description: "更新模块运行设置(机密字段掩码占位不覆盖)", requires: "wecom-bot:settings:update", sideEffect: "write" },
  ],

  mcpTools: [
    { name: "wecom-bot.listGroups", capability: "listGroups", inputSchemaRef: "ListGroupsInput", outputSchemaRef: "GroupList", description: "查询已注册企微群列表;只读,供 Agent 自由调用" },
    { name: "wecom-bot.upsertGroup", capability: "upsertGroup", inputSchemaRef: "UpsertGroupInput", outputSchemaRef: "Group", description: "注册或更新一个企微群(写操作,需留痕)" },
    { name: "wecom-bot.listMcp", capability: "listMcp", inputSchemaRef: "ListMcpInput", outputSchemaRef: "McpServerList", description: "查询已注册的 MCP server 列表;只读" },
    { name: "wecom-bot.setGroupMcp", capability: "setGroupMcp", inputSchemaRef: "SetGroupMcpInput", outputSchemaRef: "GroupMcpList", description: "设置某群的 MCP 授权白名单(写操作,控制 Agent 在该群可用哪些工具)" },
    { name: "wecom-bot.generateReport", capability: "generateReport", inputSchemaRef: "GenerateReportInput", outputSchemaRef: "ReportResult", description: "为指定企微群即时生成某日日报(写操作,会解密读取当日消息并调用 LLM)" },
    { name: "wecom-bot.listFeedback", capability: "listFeedback", inputSchemaRef: "ListFeedbackInput", outputSchemaRef: "FeedbackList", description: "查询群内 bug / 优化建议反馈;只读" },
  ],

  cliCommands: [
    { command: "wecom-bot groups", capability: "listGroups", args: [{ name: "keyword", required: false, description: "群名关键字过滤" }], description: "命令行查询已注册企微群" },
    { command: "wecom-bot group-set", capability: "upsertGroup", args: [{ name: "id", required: true, description: "群 id(=conversation_id)" }, { name: "name", required: true, description: "群名" }], description: "命令行注册或更新企微群" },
    { command: "wecom-bot mcp", capability: "listMcp", args: [], description: "命令行查询已注册 MCP server" },
    { command: "wecom-bot report", capability: "generateReport", args: [{ name: "groupId", required: true, description: "群 id" }, { name: "day", required: false, description: "日期 YYYY-MM-DD,默认今天" }], description: "命令行为某群即时生成日报" },
    { command: "wecom-bot run-summaries", capability: "runDailySummaries", args: [], description: "命令行触发全部启用日报群的日报生成与回写" },
  ],

  schedules: [
    // 每天 09:00 跑一次:扫描启用日报的群,逐群生成日报并 Webhook 回写。capability 须在 core 同名存在。
    { capability: "runDailySummaries", cron: "0 9 * * *", description: "每日 09:00 生成并回写各群日报" },
  ],

  dependencies: [],

  meta: {
    owner: "workstream-wecom-bot",
    healthCheck: "/wecom-bot/health",
    repoPath: "modules/wecom-bot",
  },
};

export default manifest;
