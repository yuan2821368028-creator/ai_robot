# ERP Platform Starter（系统管理基座脚手架）

一个可复用的**前后端一体平台底座**，从生产 ERP 平台抽离而来，**只保留地基 + 系统管理**，业务模块已全部移除，另附一个最小 `demo` 模块作"照着抄"的模板。拿它直接开发新项目。

- **前端**：Vue 3 + [Vben Admin](https://github.com/vbenjs/vue-vben-admin) 5.x + Ant Design Vue（门户外壳，按权限动态生成菜单/路由）
- **后端**：NestJS BFF（统一鉴权 + 模块装配宿主 + 平台能力）
- **权限**：node-casbin RBAC + 数据范围（self / dept / dept_and_child / custom / all）
- **身份**：Logto（OIDC）；**开发态默认免登录**，无需配 Logto 即可进系统
- **模块化**：每个业务域是可插拔模块，`module.manifest.ts` 声明即接入，平台自动挂载 API/事件/迁移/MCP/CLI，**新增模块零改平台代码**
- 基础设施：PostgreSQL(+pgvector) · Valkey(Redis) · NATS · SeaweedFS(S3) · Logto · OpenTelemetry · Grafana，一条命令 docker 起全套

---

## 目录结构

```
erp-platform-starter/
├─ platform/
│  ├─ shell/         前端门户（Vben 独立 monorepo，真正用的 app 是 apps/web-antd）
│  ├─ bff/           后端 BFF（NestJS）：鉴权 + 系统管理 + 模块宿主 + 平台能力
│  ├─ authz/         Casbin 权限引擎（RBAC + 数据范围）
│  └─ identity/      Logto 应用/资源 seed 脚本 + 企业微信连接器
├─ packages/
│  ├─ contracts/     模块契约（ModuleManifest 类型 + zod 校验）
│  ├─ sdk/           模块端口层（AuthContext / sql / 事件 / 文件，模块只依赖它）
│  └─ module-kit/    gen:module 生成器
├─ modules/
│  └─ demo/          示例模块模板（一核三面：core / api / mcp / cli / events，照此新增）
├─ infra/            docker-compose（全套基础设施）+ 初始化脚本
└─ docs/             架构 / 模块模型 / manifest 规范 / 开发说明
```

> **系统管理**在 `platform/bff/src/admin/`（后端）+ `platform/shell/apps/web-antd/src/views/{system,platform,monitor}/`（前端）。

---

## 前置

- **Node ≥ 22**（建议 nvm/fnm）
- **pnpm**：`corepack enable`（按 `package.json` 的 `packageManager` 自动激活）
- **Docker + Docker Compose**

---

## 快速启动

```bash
cd erp-platform-starter

# 1) 基础设施（PG/Valkey/NATS/SeaweedFS/Logto/OTel/Grafana）
cp .env.example .env                       # docker-compose 用的端口/密码
pnpm infra:up

# 2) 后端 BFF（NestJS，:8787）
cp platform/bff/.env.example platform/bff/.env   # 开发态默认免登录(AUTH_DEV_FALLBACK=1)
pnpm install                               # 安装根 workspace（bff/packages/modules）依赖
pnpm --filter @platform/bff dev            # 首次启动会自动建 platform_core 表结构

# 3) 前端门户（Vben，:5666）
#    注意：shell 是独立 monorepo，依赖要单独装一次
pnpm -C platform/shell install
pnpm -C platform/shell dev                 # = pnpm -C platform/shell dev:antd

# 打开 http://localhost:5666 —— 开发态免登录，直接以 admin 进入
```

前端 `/api` 默认代理到 `http://localhost:8787`（可用 `BFF_TARGET` 覆盖）。所以 **BFF 必须在 8787**（`platform/bff/.env` 的 `BFF_PORT`）。

### 开发态免登录怎么生效的

- 前端：未配 `VITE_LOGTO_*`（即没有 `.env.local`）→ `devNoAuth=true`，发 `dev-no-auth` 令牌。
- 后端：`AUTH_DEV_FALLBACK=1` → 无有效 token 的请求兜底为 **admin**（全权限）。
- 这样不依赖 Logto 也能跑通"进门户 → 看系统管理 → 增删改查"。**生产务必关掉**（见下）。

---

## 包含的系统管理功能

| 分区 | 页面 |
|---|---|
| 组织与权限 | 用户管理 · 角色管理 · 部门管理 · 岗位管理 · 菜单管理 · 客户端管理 |
| 基础配置 | 字典管理 · 参数设置 · 通知公告 |
| 平台服务 | 审批中心 · 文件管理 · 通知中心 |
| 日志与监控 | 登录日志 · 审计日志 · 在线用户 · 缓存监控 · 事件总线 |

后端对应能力：`admin`(用户/角色/部门/权限/菜单/字典) · `authz`(Casbin) · `files` · `approval`(XState 审批流) · `notify` · `audit` · `events`(NATS outbox) · `config`(feature flag) · `copilot`(AI 助手)。

---

## 新增一个业务模块

两种方式，任选其一：

```bash
# 方式 A：生成器（推荐）
pnpm gen:module sales --name "销售" --domain crm-pms
pnpm contracts:check        # 校验 manifest 合规

# 方式 B：照抄 demo
cp -r modules/demo modules/sales   # 改 module.manifest.ts 的 id/name/dbSchema，及 src/* 路由前缀
```

模块只依赖 `@platform/contracts`（类型）和 `@platform/sdk`（运行时），**不碰 BFF 内部代码**。建表 SQL 放 `modules/<id>/db/migrations/*.sql`，BFF 启动时按文件名顺序幂等执行。要让菜单出现，在 manifest 的 `frontend.menu` 声明并放对应页面（见 `modules/demo` 与 `docs/module-manifest-spec.md`）。

---

## 切到真实 Logto 登录（上生产前）

1. 起 Logto 后到管理台(`:3002`)建 SPA 应用 + API 资源，或用 `pnpm --filter @platform/identity seed`。
2. 后端 `platform/bff/.env`：`AUTH_DEV_FALLBACK=0`，填 `LOGTO_M2M_APP_ID/SECRET`、`LOGTO_ENDPOINT`、`API_RESOURCE_INDICATOR`。
3. 前端：`cp platform/shell/apps/web-antd/.env.local.example platform/shell/apps/web-antd/.env.local`，填 `VITE_LOGTO_ENDPOINT/APP_ID`、`VITE_API_RESOURCE`。

---

## 基础设施端口（默认，见 .env.example）

| 服务 | 端口 |
|---|---|
| PostgreSQL(+pgvector) | 5432 |
| Valkey (Redis) | 6379 |
| NATS / 监控 | 4222 / 8222 |
| SeaweedFS S3 | 8333 |
| Logto / 管理台 | 3001 / 3002 |
| OTel Collector | 4317 / 4318 |
| Grafana | 3000 |
| BFF | 8787 |
| 前端门户 | 5666 |

---

## 常用命令

| 命令 | 作用 |
|---|---|
| `pnpm infra:up` / `infra:down` / `infra:logs` | 基础设施起停与日志 |
| `pnpm --filter @platform/bff dev` | 起后端 BFF |
| `pnpm -C platform/shell dev` | 起前端门户 |
| `pnpm gen:module <id> --name "名称" --domain <domain>` | 生成一个新模块（三面齐全） |
| `pnpm contracts:check` | 校验所有模块 manifest |
| `pnpm typecheck` | 根 workspace 类型检查 |

---

## 说明

- **`platform/shell` 是独立的 pnpm monorepo**（Vben 自带），不在根 workspace 内，依赖须 `pnpm -C platform/shell install` 单独安装、单独构建。
- 仓库里**不含任何真实密钥**：`.env` / `.env.local` 未打包，只提供 `*.env.example`。首次按上面 `cp` 一下即可。
- 更多设计见 `docs/`：`platform-architecture.md`(架构) · `module-model.md`(模块模型) · `module-manifest-spec.md`(契约规范) · `dev-setup.md`(开发环境)。
