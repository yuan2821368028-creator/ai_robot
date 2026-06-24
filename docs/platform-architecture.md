# 统一机器人 ERP 平台 · 架构决策与总体设计（2026-05）

> 背景：物流分拣（机器人/自动化）企业，已有 6 个孤岛系统、约 26 万行代码、4 种技术栈（Python / Go / Node-TS），领域有重叠。目标：融合成一个统一平台——插件式模块化、大家进同一个系统、按权限各看各的、右侧挂 AI Agent。项目均未上线，可从头、可改造、可换架构。本文给出决策与总体架构。

---

## 一、决策（结论先行）

**不要全部从头重写，也不要把某一个系统"改造成全部"。正确的是第三条路：新建一个"平台外壳/底座"，把现有系统作为领域模块逐个接入并去重（绞杀式融合）。**

理由三条：

1. **资产太重，重写不划算。** 26 万行真实业务逻辑（采购、排产、协同、仓储、绩效），重写是以年计的高风险返工，AI 再快也得逐个理解业务、重做数据迁移。
2. **多语言异构是既成事实，强行统一语言不现实也无必要。** 2026 年统一平台靠的是**契约（API/事件/MCP）+ 统一门户 + 统一身份**，不是同一套代码库。让 Go/Python/Node 各自留在擅长的域，用契约互通。
3. **真正缺的是"平台层"，不是业务层。** 现在 6 个系统各有各的登录、各的权限、各的前端，缺一个把它们粘起来的外壳和底座。新建这一层，价值最高、风险最低。

> 一句话：**业务模块复用，平台底座新建，靠契约融合，按域去重。**

---

## 二、2026 趋势佐证（为什么这套架构是对的）

调研（2026-05，来源见文末）支撑了每一个关键选择：

- **模块化单体 + 少量服务的混合架构在 2026 成为主流**，纯微服务正被"收敛"（42% 的组织在合并微服务）。稳定域用内聚的模块化核心，只有运维特性真正不同的部分（伸缩/隔离/发布节奏）才拆服务——**IoT/Fleet 与 AI 正是该拆出去的两块**。
- **Agent 正在经历"微服务化"**：编排器 + 专才子 Agent 并行协作。**MCP 已成事实标准**（OpenAI 已采纳，Assistants API 计划 2026 年中下线，社区 MCP server 已超 1000 个）。Gartner 预测**到 2026 年底 40% 企业应用将内嵌 AI Agent**。
- **嵌入式 Copilot 的标准形态** = RAG 检索 + 工具调用（带权限范围）+ 治理边界 + 模型路由层（重推理用大模型 API、高频窄任务用小模型）。这正是"右侧 AI 侧栏"的正确做法。
- **微前端在 2026 成熟**（Module Federation 3.0 + 原生 ESM Federation + Nx/Turborepo monorepo），让多团队把各自应用汇入一个一致的门户——**这正好实现"大家进同一个系统、各看各的"**。
- **AI 近 100% 编码改变了瓶颈**：写代码不再是瓶颈，**边界、契约、验证**才是。所以架构投资要压在：清晰的模块契约、契约/Schema 优先、强评测与可观测性、以及"一切能力皆可被 Agent 调用（MCP）"。同时，AI 让"消除重复域、跨栈重构"的成本大幅下降——**跨系统去重在 2026 比以往可行得多**。

---

## 三、总体架构（七层）

```
① 统一门户外壳（微前端）  ──一次登录·按权限各看各的·右侧 AI Copilot 侧栏
② 接入与统一身份         ──API网关/BFF · 企业微信→Keycloak · RBAC/ABAC(数据级) · 审计
③ 插件式领域模块(可异构)  ──CRM+PMS / 供应链 / 生产制造 / FSM / 机器人IoT / 绩效HR
④ 平台共享底座           ──事件总线 · 契约注册 · 数据中台+多租户 · 配置中心
⑤ 数据与 AI 域           ──模型路由网关 · RAG/向量 · MCP工具层+Agent编排 · 护栏/评测/成本
⑥ IoT / 边缘服务         ──边缘网关 · 时序库 · OTA · 告警事件中心（独立伸缩）
   (贯穿) 统一身份+RBAC · 可观测性/审计/成本
```

### 各层职责与选型

**① 统一门户外壳（新建）**
微前端：Module Federation（配 Nx/Turborepo monorepo）。一个门户壳子负责登录、统一导航、主题、权限菜单；各业务系统的前端作为 remote 接入，**保留各自技术栈（Vue/Vben 均可）**。用户登录一次，门户按其角色/数据范围渲染可见的模块和数据——"各看各的"在这一层落地。右侧常驻 **AI Copilot 侧栏**。

**② 接入与统一身份（新建，最先做）**
- 认证：**Keycloak** 作身份中枢，**企业微信**作上游 IdP（社区有现成插件）。所有系统的自研登录逐步收敛到这里。
- 授权：集中式 **RBAC/ABAC**（Casbin / OpenFGA），**支持数据级/行级权限**，人与 AI Agent 同为受治理主体（Agent 用 service account）。
- 网关：统一在边缘做认证、限流、路由聚合。

**③ 插件式领域模块（复用为主，可异构）**
按 DDD 划六大领域，每个域指定**唯一权威系统**，重叠的合并：

| 领域 | 权威来源 | 处置 |
|---|---|---|
| 商机与项目交付 CRM+PMS | 天工排产(Go) | 复用排产能力，新建 CRM/商机 |
| 供应链 SRM+采购+库存 | 供应链系统(Py) | **三合一去重**：吸收供应商协同(TS)+WMS(TS) |
| 生产制造 MES+APS | 供应链系统生产域 | 复用并扩建 |
| 现场实施与售后 FSM | — | 新建 |
| 机器人本体 IoT+Fleet | — | 新建（独立服务，见⑥） |
| 绩效与人力 HR | Optima(Py) | 复用 |

**铁律**：模块之间只通过 API 契约或事件通信，**禁止跨域直接连对方数据库/外键**。这是将来能独立演进、能拆服务的前提。

**④ 平台共享底座（新建，最该打牢）**
事件总线（跨域解耦）、契约/Schema 注册（OpenAPI + AsyncAPI）、数据中台 + 多租户（`tenant_id`/组织维度，每域数据自治）、配置中心（特性开关/灰度）。

**⑤ 数据与 AI 域（新建）**
- 模型路由网关（**模型无关**，随时换新模型；重推理走大模型、高频窄任务走小模型）。
- RAG / 向量检索（跨域问数与知识问答）。
- **MCP 工具层 + Agent 编排**：每个领域模块把能力暴露成 MCP 工具，编排器调度专才子 Agent。**Agent 调用业务能力时复用②的同一套 RBAC**——绝不开后门。
- 护栏 + 评测（Eval 可回归）+ 成本监控。

**⑥ IoT / 边缘服务（新建，独立）**
边缘就近过滤遥测、只上报可执行告警；时序数据库存遥测；OTA 灰度升级；告警接入事件总线。因实时性/伸缩特性与业务系统迥异，**独立成服务**（符合 2026 "稳定域内聚、特殊域拆分"的混合架构）。

**贯穿层**：统一身份+RBAC、可观测性（OpenTelemetry 全链路 + LLM 成本）贯穿所有层。

---

## 四、技术选型建议

| 层 | 选型 | 备注 |
|---|---|---|
| 门户/微前端 | Module Federation 3.0 + Nx/Turborepo | 各 remote 保留原栈 |
| 身份 | Keycloak + 企业微信 IdP 插件 | OIDC，RS256/JWKS |
| 授权 | Casbin 或 OpenFGA | 集中策略，数据级 |
| 网关 | Kong / APISIX / Traefik | 边缘统一认证 |
| 事件总线 | 起步 NATS / Redis Stream，量大转 Kafka | outbox 模式 |
| 业务模块 | 各域保留 Go / Python / Node | 契约优先 |
| 数据 | 业务用 PostgreSQL（pgvector 备 RAG），时序用 TimescaleDB/InfluxDB | 现 MySQL 可渐进迁移 |
| AI | 模型路由(LiteLLM) + MCP 官方 SDK + LangGraph + 向量库 | 模型无关 |
| 可观测 | OpenTelemetry + Grafana 栈 | 含 LLM 成本 |
| 编排/部署 | Docker + Compose 起步，服务化后上 K8s | 不要提前上 K8s |

> 关于语言：**不强求统一**。新建的"平台外壳/AI 域"建议用 TypeScript（前端一体、AI/MCP 生态顺）；业务模块各留原栈。Python 后端在 AI/MCP 上反而是优势，保留。

---

## 五、演化路线图（绞杀式，分阶段，不停机）

**阶段 1 · 立底座（地基，1～2 个月）** 🔴
搭门户外壳 + Keycloak（接企业微信）+ API 网关 + 集中 RBAC + OpenTelemetry。先让**一个**现有系统（建议供应链系统）作为首个 remote 接入门户、走统一登录，跑通端到端。

**阶段 2 · 逐个接入 + 去重** 🔴
其余系统依次接入门户、收敛登录、暴露 API 契约。**重点处理供应链域的三系统去重**（供应链系统 / 供应商协同 / WMS）——定权威、迁数据、合边界。AI 可大幅加速这部分重构。

**阶段 3 · 沉淀平台能力** 🟠
事件总线 + 契约注册 + 多租户落地；模块间从直连改为契约/事件调用；补齐生产制造、新建 FSM。

**阶段 4 · 数据与 AI 域 + IoT** 🟠
把各域能力包成 MCP 工具，上线 Copilot 侧栏（RAG + 工具调用 + 同一 RBAC）；IoT/Fleet 作为独立服务接入。

| 优先级 | 事项 | 阶段 |
|---|---|---|
| 🔴 P0 | 门户外壳 + 统一身份(企业微信) + 网关 | 1 |
| 🔴 P0 | 集中 RBAC/ABAC（数据级） | 1 |
| 🔴 P0 | 供应链三系统去重 | 2 |
| 🟠 P1 | 事件总线 + 契约 + 多租户 | 3 |
| 🟠 P1 | AI 域：MCP 工具 + Copilot + RAG | 4 |
| 🟠 P1 | IoT/Fleet 独立服务 | 4 |
| 🟢 P2 | 可观测性持续完善、成本治理 | 持续 |

---

## 六、给决策者的一句话

你不缺业务系统，缺的是把它们粘成一个平台的"底座"。**别重写、别强行统一语言**——新建平台外壳与统一身份，让现有系统按域接入、按契约互通、按权限各看各的，再把 AI 作为统一的 Copilot 叠加在所有域之上。2026 年的红利是 AI 让"接入 + 去重 + 包装成工具"这些活变得很快——但前提是边界和契约你先定对。

---

### 参考来源（2026-05 检索）
- Anthropic《2026 Agentic Coding Trends Report》；Claude Blog《Eight trends defining how software gets built in 2026》
- The New Stack《5 Key Trends Shaping Agentic Development in 2026》
- ancient.global《Microservices vs Modular Monolith in 2026》；teksystems《From Microservices to Multi-Agent AI Systems》；paulserban.eu《Microservices vs Monolithic in AI Agent Systems》
- weskill.org《Micro-frontends 2026: Module Federation 3.0 & Native ESM Federation》；module-federation.io
- growexx《Build an Enterprise AI Copilot: 2026 Playbook》；slashdev《RAG for Enterprise SaaS》
- oxmaint《IoT Edge Computing for Robot Maintenance 2026》；portainer《Fleet Device Management》
