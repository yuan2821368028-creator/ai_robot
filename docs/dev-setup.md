# 开发环境与脚手架使用

> 阶段 0 骨架。包管理用 **pnpm**（workspaces），编排用 Turborepo，TS 直跑用 **tsx**，基础设施用 Docker Compose。

## 前置
- Node ≥ 22（建议用 nvm/fnm）
- pnpm（`corepack enable`，按根 `package.json` 的 `packageManager` 自动激活）
- Docker + Docker Compose

## 首次启动
```bash
cd erp-platform-starter
cp .env.example .env                       # docker-compose 用的端口/密码
pnpm infra:up                              # 起 PG/Valkey/NATS/SeaweedFS/Logto/OTel/Grafana

cp platform/bff/.env.example platform/bff/.env   # 开发态默认免登录(AUTH_DEV_FALLBACK=1)
pnpm install                               # 根 workspace 依赖
pnpm --filter @platform/bff dev            # BFF  :8787/api/health（首次自动建表）

pnpm -C platform/shell install             # shell 是独立 monorepo，单独装一次
pnpm -C platform/shell dev                 # 门户 :5666（开发态免登录直接进）

# 接真实 Logto：见 README「切到真实 Logto 登录」一节
```

## 常用命令
| 命令 | 作用 |
|---|---|
| `pnpm infra:up` / `infra:down` / `infra:logs` | 基础设施起停与日志 |
| `pnpm gen:module <id> --name "名称" --domain <domain>` | 生成一个 Agent-Native 模块（三面齐全） |
| `pnpm contracts:check` | 校验所有模块 manifest（CI 必跑，未过禁合并） |
| `pnpm typecheck` | 全仓类型检查 |
| `pnpm --filter @platform/bff dev` | 单独起某个 workspace |

## 基础设施端口（默认）
| 服务 | 端口 | 备注 |
|---|---|---|
| PostgreSQL(+pgvector) | 5432 | 平台库 + logto 库 |
| Valkey | 6379 | 缓存/队列 |
| NATS | 4222 / 8222 | 事件总线 / 监控 |
| SeaweedFS S3 | 8333 | 自建对象存储（S3 兼容） |
| Logto | 3001 / 3002 | 身份 / 管理台 |
| OTel Collector | 4317 / 4318 | gRPC / HTTP |
| Grafana | 3000 | 看板 |

## 生成模块示例
```bash
pnpm gen:module demo --name "示例" --domain demo
pnpm contracts:check        # 新模块默认即合规
```

## domain 取值
`crm-pms` · `supply-chain` · `mes-aps` · `fsm` · `iot-fleet` · `hr`
