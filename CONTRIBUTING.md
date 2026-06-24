# 协作指南 / Contributing

机器人 ERP 统一平台是一个 **monorepo（单仓库）模块化单体**：一个底座 + 多个业务模块，
靠 `module.manifest.ts` 自动装配。本文是新人接手一个模块的标准流程与铁律。

## 仓库结构

```
platform/        底座（不要随便动）
  bff/           NestJS BFF :8787，鉴权 + 模块运行时宿主
  ai-gateway/    AI 网关 :8790
  shell/         前端门户 Vben Admin（web-antd :5666）
packages/        共享契约（不要随便动）
  sdk/           模块访问底座的唯一端口（sql/withTx/notify/...）
  contracts/     manifest 契约 + 校验
modules/         业务模块 —— 你的主战场
  wms/ hr/ pms/ device-fleet/
docs/            文档（架构图见 docs/architecture/）
```

## 协作模型：单仓 + 每模块一条分支 + PR 合并

- 一个 GitHub 仓库，**不拆多仓、不用 git submodule**（会破坏全局契约校验与共享 SDK）。
- `main` 受保护：永远绿、永远可部署，**禁止直推**。
- 每个任务从 main 切 feature 分支：`feat/<module>-xxx`、`fix/<module>-xxx`。
- 干完开 PR → CI 绿 + review → **squash merge** 进 main。
- **没有"最后一次性大融合"**：每个模块持续小步并进，main 时刻是集成好的状态。

### 接一个模块的标准流程

```bash
git clone https://github.com/sheridiany/TgPlatform.git
cd robot-erp-platform
pnpm install
cp .env.example .env            # 填入真实值（这份不会进仓）

git switch -c feat/wms-xxx      # 从最新 main 切分支

# —— 只在自己模块的目录里写 ——
# 合并前本地四道门必须过：
pnpm typecheck && pnpm contracts:check && pnpm test
# 动了前端再加：
pnpm --filter web-antd build

git push -u origin feat/wms-xxx  # 开 PR → CI → review → squash merge
# 下一个任务从最新 main 重新切分支，别在老分支上接着堆
```

---

## 五条协作铁律

### 1. 不准自助改 `packages/sdk` / 底座

SDK 是模块与底座之间的**契约**，所有模块都依赖它。需要新底座能力（如某个 `notify()` 端口）时，
**找底座 owner（@sheridiany）加，不要自己进 `packages/sdk` 写**。职责分明：底座给能力，模块用能力。
`.github/CODEOWNERS` 已对底座路径设防，PR 改到这些路径会强制 owner review。

### 2. 模块前端只住三处，路由自动聚合

每个模块的前端代码只放在：

| 用途 | 路径 |
|---|---|
| 路由 | `platform/shell/apps/web-antd/src/router/routes/modules/<module>.ts` |
| 页面 | `platform/shell/apps/web-antd/src/views/<module>/` |
| 接口 | `platform/shell/apps/web-antd/src/api/<module>.ts` |

路由文件由 `routes/index.ts` 的 `import.meta.glob('./modules/**/*.ts')` **自动收集合并**，
**不要去改 `routes/index.ts` / `core.ts`**，也不要把多个模块塞进同一个路由文件。
菜单来自各模块 `module.manifest.ts` 的 `frontend.menu`。两条线都已隔离，模块间零冲突。

### 3. 数据库迁移：追加新号，别改旧的

每个模块的迁移在 `modules/<m>/db/migrations/NNN_xxx.sql`，按模块各自从 001 编号，跨模块不撞号。

- **已应用过的迁移永远不改**：要改表结构 → 新建 `NNN_alter_xxx.sql`（改旧文件不会重跑，会导致 schema 裂开）。
- **同模块两人并行**：开 PR 前先看 main 上该模块最大号，往后顺延；或同一时间只让一人碰该模块迁移。

### 4. `pnpm-lock.yaml` 冲突 —— 重新生成，别手改

它是自动生成的锁文件，手改必坏。冲突时：

```bash
git checkout --theirs pnpm-lock.yaml   # 先取一方
pnpm install                            # 按各 package.json 重新算出正确 lock
git add pnpm-lock.yaml && git rebase --continue
```

`package.json` 才是真相源（正常 git 合并）。尽量复用已有依赖、集中加新包，减少冲突窗口。

### 5. 密钥绝不进仓

- 真密钥（DB 密码 / API key / secret）**只进未被追踪的 `.env`**（`.gitignore` 已盖住任意层级的 `.env`）。
- Vben 的 `.env.development` / `.env.production` **是进仓的**，只能放公开的 `VITE_` 变量，**严禁放真密钥**。
- 新增环境变量 → 同步在 `.env.example` 补上变量名（空值），让新人知道要配哪些。

---

## 隔离铁律（贯穿全栈，CI 会挡）

- 模块只经 `@platform/sdk` 端口访问底座，**绝不直连 BFF 内部、绝不裸写 `platform_core.*` 表**。
- 写库 + 发事件放进同一个 `withTx`（outbox 原子，事件不丢）。
- 一份 capability 同时暴露 API / MCP / CLI 三面。

`pnpm contracts:check` 会校验 manifest schema、全局 id 唯一性、隔离铁律与跨 schema 裸写。

## CI 门禁

PR 必须全绿才能合：`typecheck` / `test` / `contracts:check` / 门户 `build`。
（见 `.github/workflows/ci.yml`）

## 分支保护（仓库管理员在 GitHub 网页设置）

GitHub → Settings → Branches → 给 `main` 加规则：
- ☑ Require a pull request before merging（require approvals: 1）
- ☑ Require review from Code Owners
- ☑ Require status checks to pass（勾选 `backend` 和 `portal` 两个 CI job）
- ☑ Require branches to be up to date before merging
- ☑ Do not allow bypassing the above settings
