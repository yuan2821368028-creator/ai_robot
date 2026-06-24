# EngineSeen 迁移到平台 · 程序级架构设计

> 目标：把现有的 EngineSeen（一个 GEO/LLM 可见度监测产品，Next.js 前端 + Python 核心）整体重建到本平台地基上，拆成多个标准业务模块。本文是**程序级架构 spec**——定模块边界、契约、跨切决策与相位；每个模块后续各自走 spec → plan → 实现。

> 日期：2026-06-15 ｜ 状态：已评审通过架构方向，待逐模块细化

---

## 一、背景与三个已锁定的决定

EngineSeen 现状（事实）：

- 前端：Next.js + React，~40 个路由（18 个公开 PLG 漏斗页 / 5 个 `/me` 登录自服务 / 9 个 `/see` 运营后台 / 诊断与登录页）。
- 后端核心：Python，`packages/core/src/engineseen/`（litellm 调用、5 维 LLM-as-Judge 评分、信息源爬虫、playbook 生成、APScheduler 定时）。
- 数据：PostgreSQL，21 张表。
- 身份：NextAuth（自带 users/accounts/sessions）。

与本平台技术栈（NestJS 11 + Vue 3/Vben 5 + postgres.js + Logto + Casbin + NATS + 一核三面模块架构）**完全异构**。唯一同构的一层是 PostgreSQL。

**已锁定的三个决定：**

1. **Python 核心全量重写成 TypeScript**，做成平台原生模块（不保留 Python sidecar）。LLM 调用走平台已集成的 `@ai-sdk`。
2. **按业务域拆成多个模块**（而非一个大模块）。
3. **单一 Vben 前端**：18 个公开漏斗路由在路由守卫里开白名单免登录，不另起独立公开站。

---

## 二、平台复用层（不重写，直接换成平台能力）

EngineSeen 有一大块基础设施在本平台已开箱即用，迁移时**删掉自有实现、换成平台的**：

| EngineSeen 现有 | 换成平台 | 净效果 |
|---|---|---|
| NextAuth（users/accounts/sessions/verification_tokens） | **Logto OIDC** | 身份认证整层删除 |
| `/see/*` 无鉴权、靠 proxy 隔离 | **Casbin RBAC + 角色/菜单** | 运营后台获得真权限 |
| `brand_submission_log` 审计 + `/see/log` | 平台 **audit_log** | 审计换平台 |
| `notify/wecom_robot.py` 企业微信告警 | 平台 **notify 模块（已含企业微信）** | 通知换平台 |
| 文件 / Excel 导出 | 平台 **files（SeaweedFS）+ xlsx** | 文件换平台 |
| 门户外壳 / 登录页 / 侧边栏 / i18n | Vben **shell + @vben/locales** | 外壳换平台 |

身份、权限、审计、通知、文件、门户外壳、国际化——这 7 块复用。真正要写的只剩 EngineSeen 的业务域。

---

## 三、模块拆分（7 个业务模块）

每个模块 = `core/`（能力核心，唯一真源）+ `web/`（微前端 remote）+ `api/` + `mcp/` + `cli/` + `db/`（独立 schema）+ `module.manifest.ts`。模块间**不跨 schema 查表、不互相 import**，只通过契约（对方 API / 事件）协作。

下表对照 EngineSeen 那张「五段工作流市场图」标注每个模块覆盖的阶段：

| 模块 | 市场图阶段 | DB schema 主要表 | 契约依赖 | 职责 |
|---|---|---|---|---|
| **`brand`** | 贯穿全程（主数据） | `brand_pool`、submissions | — | 品牌库、提交、审批；其余模块按 `brand_id` 引用 |
| **`engine`** | ①⑤ 的算力内核 | `engine_secrets`、`scan_records`(月分区)、`scan_scores` | brand | 20-LLM 调用、扫描 pipeline、5 维 LLM-as-Judge 评分、**对外暴露趋势/可见度查询 API** |
| **`diagnose`** | **① 诊断检测** | `diagnosis_brand_inputs`、`diagnoses`、`diagnosis_responses`、`diagnosis_dim_scores` | engine, brand | PLG 免费诊断漏斗（匿名可跑） |
| **`monitor`** | **⑤ 持续监测** | `watchlists`、`anomalies` | engine, brand | 定时扫描编排、sentinel 异常检测、告警、watchlist、趋势看板（数据读 engine API） |
| **`playbook`** | **③ 内容优化** | `brand_playbooks` | engine, brand | 30 天优化作战图生成 |
| **`sources`** | **② 溯源归因** | `information_sources`、`source_attributions` | brand | 信息源爬虫 + 展示（phase 1 保持 stub） |
| **`account`** | 商业层 | plan、invitations、api_keys | 平台 identity | 订阅 plan、付费墙 tier、增长（邀请）、开发者 API key |

设计要点：

- **`engine` 是算力内核，不是一个产品域**。scan + scoring + LLM 调用三者强耦合（共享重试 / 限速 / token 计费），硬拆成三个模块只增加契约开销。`diagnose` / `monitor` / `playbook` 通过 engine 的契约调用它。
- **第 ④ 段「创作发布」现状为 0**，不建模块。
- **第 ② 段 `sources` 是真护城河但当前是 stub**：phase 1 只搬爬虫和展示；passage 级溯源算法（embedding + similarity，写 `source_attributions`）归到后续「具体功能优化」，不在本次迁移范围。

---

## 四、四个跨切（cross-cutting）落地决策

### 4.1 engine 同时拥有「扫描数据 + 趋势查询」

平台铁律禁止跨 schema 查表，但 `monitor` 的趋势看板要读几百万行 `scan_scores`，逐次走 API 不现实。因此：

- **`engine` 既生产 scan 数据、也对外暴露趋势 / 可见度查询 API**（如 `engine.getBrandTrend`、`engine.getVisibilityScore`）。
- **`monitor` 退成编排层**：调度 + 异常检测 + 告警 + watchlist，通过 engine 的查询 API 和事件 `engine.scored` 消费数据，不直接碰 `engine` schema。

### 4.2 定时任务走平台原生 `schedules`（不引 BullMQ）

> 修正：实现期发现平台自带模块级 cron 宿主（`platform/bff/src/modules/module-cron.host.ts`）。模块在 manifest 声明 `schedules: [{ capability, cron, description }]`，平台 cron 宿主按 cron 表达式以 service 身份调用该 capability。无需自建 BullMQ。

替掉 Python 的 APScheduler，迁到 `monitor` 模块的 capability + manifest schedules：

- 06:00 / 19:00 全量扫描（n_samples=3，晚间带 sentinel）
- 周一 09:00 周报
- `scan_records` 月度分区维护（建下月分区）

模块 DB 迁移亦走平台机制：`modules/<id>/db/migrations/*.sql`，BFF 启动时由 `module-migrate.ts` 按文件名顺序幂等执行（记 `platform_core.module_migration`），失败模块被隔离不拖垮平台。

### 4.3 身份与付费墙三层 tier 映射

Logto 管登录，产品订阅层在 `account`：

| tier | 判定 | 可见内容 |
|---|---|---|
| anonymous | 无 Logto session | 报告封面 + 1 短 AI 片段 + 总分 + paywall |
| free | 有 session + `account.plan = free` | 展开 council + 5 维度 + radar；锁 time-travel / playbook |
| pro / starter / enterprise | `account.plan ∈ {…}` | 全解锁 |

原 `users.plan` 列搬进 `account`，按平台 user id 关联。`/r`、`/diagnose` 的三层 teaser 逻辑照搬，数据源换 account。

### 4.4 公开路由白名单 + 双布局

- Vben `router/guard.ts` 给 18 个公开漏斗路由打 `meta.public`，跳过 Logto 守卫。
- 公开页用独立「公开布局」（无后台侧边栏）；`/see`、`/me` 用后台布局。
- 每个模块的 `web/` remote 自己声明哪些路由是 public。
- **已知取舍**：Vben 是重型后台壳（首屏大、非 SSR、SEO 弱），公开漏斗的 SEO/SSR 是已接受的短板，留待后续专项优化。

路由归属总览：`/see/*`（运营）→ 各模块 admin 视图 + 平台 system/monitor；`/me/*`（自服务）→ account + monitor 登录视图；公开漏斗 → 各模块 public 视图。

---

## 五、相位（绞杀式，先打地基）

整个工程太大，不塞进单个实现计划。**每个模块各自走 spec → plan → 实现**，未完成的模块不注册 manifest（feature flag 关掉），对已上线零影响。

- **Phase 0 · 地基**：平台 infra 起来（docker-compose：PG/Valkey/NATS/SeaweedFS/Logto/OTel）；bff + shell 跑通；dev-no-auth 兜底。
- **Phase 1 · 内核**：`brand`（主数据）+ `engine`（LLM 调用 / 扫描 / 评分 / 维度 / prompt）。一切的地基。
- **Phase 2 · 产品域**：`diagnose`、`monitor`、`playbook`、`sources`、`account`。
- **Phase 3 · 前端与数据**：各模块 `web/` remote 三套布局（公开漏斗 / `/see` / `/me`）联邦进 shell；PG → PG 数据迁移（同库引擎，按模块 schema 重新命名空间）。

---

## 六、非目标 / 本次不做

- 第 ④ 段「创作发布」相关任何功能。
- `sources` 的 passage 级溯源算法（embedding + similarity 匹配、写 `source_attributions`）——归「具体功能优化」阶段。
- 公开漏斗的 SSR / SEO 专项优化。
- 顺手的功能增强、重构、改名——本次只做「同等功能、换栈换架构」的迁移，新功能优化后置。

---

## 七、风险与待解

- **数据迁移**：PG → PG 同引擎，整体可拷贝，但要按模块 schema 重新归属；`scan_records` 是月分区表，迁移脚本要保分区。
- **anomalies 持久化**：现状 sentinel 的 `Anomaly` 是内存对象，迁移时需落表（`monitor` schema）。
- **engine 查询 API 的性能**：趋势看板走 API 而非直查，需评估是否要在 engine 内做物化视图 / 读模型。
- **公开漏斗 SEO**：已接受短板，何时做专项待定。

---

## 八、下一步

挑 **Phase 1 的第一个模块**（建议 `engine` 内核，或先 `brand` 主数据）单独走详细实现计划（writing-plans）。
