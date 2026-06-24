# module.manifest 契约规范 v1.0

| 项 | 值 |
|---|---|
| 版本 | v1.0（2026-05-29） |
| 关联 | `module-model.md`（模块化模型）· `PRD.md` · `ROADMAP.md` |
| 适用 | 所有业务模块（`modules/*`）必须提供且通过 CI 契约校验 |

> 这是**并行开发与 Agent 接入的共同锚点**。每个模块通过一份 `module.manifest.ts` 声明自己；平台读取 manifest 自动装配（门户菜单/路由、Casbin 权限、事件总线、AI 网关 MCP 聚合）。**新增模块永不需要改平台核心代码。**

---

## 1. 设计原则

1. **声明式**：模块"声明"自己有什么，平台"装配"，而非平台逐个硬编码。
2. **三面同源**：每个能力是一个 use-case；API/MCP/CLI 三面都引用同一 use-case（见 §4）。
3. **强制 Agent-Native**：`mcpTools` 与 `cliCommands` 为**必填**，缺失则 CI 失败。
4. **权限单一数据源**：权限资源在此声明，注册到 Casbin；前端菜单/按钮从接口取数。
5. **零跨模块耦合**：依赖只能声明对方"模块 + API 契约 + 事件"，不得 import 代码或连库。

---

## 2. 类型定义（规范源）

```ts
// packages/contracts/src/manifest.ts

export interface ModuleManifest {
  /** 模块唯一标识，kebab-case，全局唯一。如 "supply-chain" */
  id: string;
  /** 展示名（中文） */
  name: string;
  /** 语义化版本 */
  version: string;
  /** 所属领域，见枚举 */
  domain: Domain;
  /** 一句话描述 */
  description: string;
  /** 独立数据库 schema 名（= id 的 snake_case），平台据此隔离 */
  dbSchema: string;
  /** 特性开关键；关闭时模块对线上隐身 */
  featureFlag: string;

  /** 前端：微前端 remote 入口 + 菜单 + 路由 */
  frontend: FrontendSpec;
  /** 权限：资源 + 操作 + 数据范围维度（注册到 Casbin） */
  permissions: PermissionResource[];
  /** 事件：发布 / 订阅（接入事件总线） */
  events: EventSpec;
  /** 能力核心：use-case 清单（三面共同的真源） */
  capabilities: Capability[];
  /** AI 面：MCP 工具（必填，至少 1 个） */
  mcpTools: McpTool[];
  /** 脚本面：CLI 命令（必填，至少 1 个） */
  cliCommands: CliCommand[];
  /** 依赖：仅声明对方模块 + 用到的 API/事件（契约级，禁止代码/库依赖） */
  dependencies?: ModuleDependency[];
  /** 健康检查与所有者元信息 */
  meta: ModuleMeta;
}

export type Domain =
  | 'crm-pms'        // 商机与项目交付
  | 'supply-chain'   // 供应链
  | 'mes-aps'        // 生产制造
  | 'fsm'            // 现场实施与售后
  | 'iot-fleet'      // 机器人本体
  | 'hr';            // 绩效与人力

export interface FrontendSpec {
  /** Module Federation remote 名 */
  remoteName: string;
  /** remote 入口 URL（构建期/运行期解析） */
  remoteEntry: string;
  /** 暴露的根路由路径，须以 /{id} 前缀，避免冲突 */
  basePath: string;
  /** 菜单项（支持多级），每项绑定可见所需权限 */
  menu: MenuItem[];
}

export interface MenuItem {
  key: string;
  title: string;          // 中文
  icon?: string;
  path: string;           // 须在 basePath 下
  /** 可见所需权限 key（任一满足即可见）；空=登录即可见 */
  requires?: string[];    // 形如 "supply-chain:purchase-order:read"
  children?: MenuItem[];
}

export interface PermissionResource {
  /** 资源 key，须以 {id}: 前缀。如 "supply-chain:purchase-order" */
  resource: string;
  /** 该资源支持的操作 */
  actions: ('read' | 'create' | 'update' | 'delete' | 'approve' | 'export' | string)[];
  /** 数据范围维度（ABAC）：声明可按哪些维度做行级隔离 */
  dataScopes?: ('self' | 'department' | 'project' | 'tenant' | string)[];
  description?: string;
}

export interface EventSpec {
  /** 本模块发布的事件 */
  publishes: EventDef[];
  /** 本模块订阅的事件（来自其他模块/平台） */
  subscribes: EventSubscription[];
}

export interface EventDef {
  /** 事件名：{id}.{aggregate}.{action}，过去式。如 "supply-chain.purchase-order.created" */
  name: string;
  /** payload schema 引用（contracts 内的 JSON Schema / zod 名） */
  schemaRef: string;
  description?: string;
}

export interface EventSubscription {
  name: string;            // 对方事件全名
  handler: string;         // 本模块处理器标识
}

export interface Capability {
  /** use-case 标识，camelCase。三面都引用它 */
  id: string;
  /** 业务语义描述（也用于 MCP 工具描述生成） */
  description: string;
  /** 执行该能力所需权限 key */
  requires: string;        // 形如 "supply-chain:purchase-order:create"
  /** 副作用级别，驱动 Agent 护栏：read 无害；write 需留痕；dangerous 需人确认 */
  sideEffect: 'read' | 'write' | 'dangerous';
}

export interface McpTool {
  /** 工具名：{id}.{capabilityId}，全局唯一，供 AI 网关聚合 */
  name: string;
  /** 绑定的 capability id（真源） */
  capability: string;
  /** 入参 JSON Schema 引用 */
  inputSchemaRef: string;
  /** 出参 JSON Schema 引用 */
  outputSchemaRef: string;
  /** 给模型看的自然语言说明（何时用、用来做什么） */
  description: string;
}

export interface CliCommand {
  /** 命令：{id} {verb}，如 "supply-chain create-po" */
  command: string;
  /** 绑定的 capability id（真源） */
  capability: string;
  /** 参数定义 */
  args: { name: string; required: boolean; description: string }[];
  description: string;
}

export interface ModuleDependency {
  /** 依赖的模块 id */
  module: string;
  /** 用到的对方 API 契约（OpenAPI operationId 列表） */
  apis?: string[];
  /** 订阅的对方事件名 */
  events?: string[];
}

export interface ModuleMeta {
  owner: string;           // 负责人/工作流
  healthCheck: string;     // 健康检查路径
  repoPath: string;        // 在 monorepo 中的路径
}
```

---

## 3. 字段与命名约定

| 对象 | 命名规则 | 示例 |
|---|---|---|
| 模块 id | kebab-case，全局唯一 | `supply-chain` |
| dbSchema | id 的 snake_case | `supply_chain` |
| 前端 basePath | `/{id}` 前缀 | `/supply-chain/orders` |
| 权限 resource | `{id}:{resource}` | `supply-chain:purchase-order` |
| 权限 key | `{id}:{resource}:{action}` | `supply-chain:purchase-order:approve` |
| 事件名 | `{id}.{aggregate}.{action}`，过去式 | `supply-chain.purchase-order.created` |
| capability id | camelCase | `createPurchaseOrder` |
| MCP 工具名 | `{id}.{capabilityId}` | `supply-chain.createPurchaseOrder` |
| CLI 命令 | `{id} {verb}` | `supply-chain create-po` |

版本：遵循语义化版本；破坏性契约变更（删字段、改语义、改权限 key）必须升 major 并走版本化评审。

---

## 4. 一核三面映射（关键）

一个能力只实现一次（capability/use-case），三面是薄适配器：

```
capability: createPurchaseOrder  (requires: supply-chain:purchase-order:create, sideEffect: write)
        │
        ├── API 面   POST /supply-chain/purchase-orders        → 调 createPurchaseOrder
        ├── MCP 面   tool "supply-chain.createPurchaseOrder"    → 调 createPurchaseOrder
        └── CLI 面   `supply-chain create-po --supplier ...`    → 调 createPurchaseOrder
```

三面统一在适配层做：① 解析调用方身份（人/Agent/脚本）→ ② 经 Casbin 校验 `requires` 权限与数据范围 → ③ 调 use-case → ④ 写审计。**逻辑不重复，权限不旁路。**

`sideEffect` 驱动 Agent 护栏：`read` 可由 Agent 自由调用；`write` 留痕；`dangerous` 需人二次确认。

---

## 5. 完整示例（节选）

```ts
// modules/supply-chain/module.manifest.ts
import { ModuleManifest } from '@platform/contracts';

export const manifest: ModuleManifest = {
  id: 'supply-chain',
  name: '供应链',
  version: '1.0.0',
  domain: 'supply-chain',
  description: '供应商、采购、库存、物流',
  dbSchema: 'supply_chain',
  featureFlag: 'module.supply-chain',

  frontend: {
    remoteName: 'supplyChain',
    remoteEntry: 'https://cdn.internal/modules/supply-chain/remoteEntry.js',
    basePath: '/supply-chain',
    menu: [
      { key: 'po', title: '采购订单', path: '/supply-chain/orders',
        requires: ['supply-chain:purchase-order:read'] },
    ],
  },

  permissions: [
    { resource: 'supply-chain:purchase-order',
      actions: ['read', 'create', 'update', 'approve', 'export'],
      dataScopes: ['department', 'project', 'tenant'] },
  ],

  events: {
    publishes: [
      { name: 'supply-chain.purchase-order.created',
        schemaRef: 'PurchaseOrderCreatedV1', description: '采购订单已创建' },
    ],
    subscribes: [
      { name: 'crm-pms.project.approved', handler: 'onProjectApproved' },
    ],
  },

  capabilities: [
    { id: 'createPurchaseOrder', description: '创建采购订单',
      requires: 'supply-chain:purchase-order:create', sideEffect: 'write' },
    { id: 'listPurchaseOrders', description: '按条件查询采购订单',
      requires: 'supply-chain:purchase-order:read', sideEffect: 'read' },
  ],

  mcpTools: [
    { name: 'supply-chain.listPurchaseOrders', capability: 'listPurchaseOrders',
      inputSchemaRef: 'ListPOInput', outputSchemaRef: 'ListPOOutput',
      description: '查询采购订单，支持按供应商、状态、时间范围过滤' },
    { name: 'supply-chain.createPurchaseOrder', capability: 'createPurchaseOrder',
      inputSchemaRef: 'CreatePOInput', outputSchemaRef: 'PurchaseOrder',
      description: '创建一张采购订单（写操作，需留痕）' },
  ],

  cliCommands: [
    { command: 'supply-chain create-po', capability: 'createPurchaseOrder',
      args: [{ name: 'supplier', required: true, description: '供应商ID' }],
      description: '命令行创建采购订单' },
  ],

  dependencies: [
    { module: 'crm-pms', events: ['crm-pms.project.approved'] },
  ],

  meta: { owner: 'workstream-supply-chain',
    healthCheck: '/supply-chain/health', repoPath: 'modules/supply-chain' },
};
```

---

## 6. CI 契约校验规则（必须全过）

1. **结构**：manifest 通过 `ModuleManifest` 类型校验（zod 运行时 + tsc）。
2. **唯一性**：`id`、`mcpTools[].name`、事件名全局唯一（跨模块查重）。
3. **Agent-Native 强制**：`mcpTools` 与 `cliCommands` 各至少 1 个；否则失败。
4. **三面同源**：每个 `mcpTool.capability` 与 `cliCommand.capability` 必须存在于 `capabilities`。
5. **权限闭环**：`capabilities[].requires`、`menu[].requires` 引用的权限 key 必须能在本模块 `permissions` 中解析出来。
6. **命名规范**：id/资源/事件/工具/路由前缀符合 §3 正则。
7. **隔离铁律**（静态扫描）：模块代码不得 `import` 其他 `modules/*`；不得出现跨 schema 的直接 SQL/外键；跨模块调用只允许经 SDK（API）或事件。
8. **契约引用**：所有 `schemaRef/inputSchemaRef/outputSchemaRef` 能在 `packages/contracts` 中解析。
9. **依赖合法**：`dependencies` 只引用已注册模块的已声明 API/事件。

> 校验脚本：`pnpm contracts:check`（本地与 CI 均跑）。未过不允许合并、不允许注册。

---

## 7. 平台如何装配 manifest

| 声明 | 平台动作 |
|---|---|
| frontend.menu/route | 门户外壳动态注册菜单与路由，按 `requires` + 用户权限渲染 |
| permissions | 注册到 Casbin，纳入统一鉴权与数据范围 |
| events | 注册到事件总线（NATS），建立发布/订阅与 schema 校验 |
| mcpTools | 汇总到统一 AI 网关的 MCP 聚合工具目录，供 Copilot/Agent 调用 |
| cliCommands | 注册到平台 CLI 入口（`erp <module> <verb>`） |
| dbSchema | 平台记录 schema 归属，迁移按模块隔离执行 |
| featureFlag | 接入配置中心，支持灰度与"半成品隐身" |

**装配时机**：构建期生成注册清单 + 运行期模块上报心跳；新增模块=新增一份 manifest 并注册，平台核心零改动。

---

## 8. 与脚手架的关系

`pnpm gen:module <name>` 生成的骨架自带一份**填好占位的 manifest** 和 `core/web/api/mcp/cli/db` 目录；开发者补全 capability 与三面适配即可。`gen:module` 同时生成通过 §6 校验所需的最小内容，保证"新模块默认就是合格的、Agent-Native 的"。

---

## 9. 变更管理

- 非破坏性新增（加 capability/工具/事件）：minor 版本，向后兼容。
- 破坏性变更（删/改字段、改权限 key、改事件 schema）：major 版本 + 版本化评审 + 迁移说明；事件用并行发布新旧版本过渡。
- `packages/contracts` 为唯一契约源，所有模块依赖其发布版本。
