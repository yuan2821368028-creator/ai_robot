# 天工群聊机器人 · WeCom Group-Chat Bot

企业微信群聊 AI 助手。**本地解密读取全量群消息** → LLM Agent(可联动 ERP 系统)→ **按"说话人本人的权限"** 回复;支持 **@、叫名字唤醒、追问接话、语音提问**,以及 **主动私信本人 / 群播报**。配套 **Web 管理控制台**,机器人、群、模型、解密、语音、ERP 对接等**全部在网页上配置,不用改代码**。

> 私有项目。仅用于读取**自有机器、自有账号**的企微数据。

---

## 核心能力

| 能力 | 说明 |
|---|---|
| **读全量(解密)** | 本地解密企微 SQLite 库(wxSQLite3 AES-128-CBC + WAL 合并),**群里所有消息都读得到**,不依赖 @、不依赖官方会话存档 |
| **被动响应** | ① @机器人　② 叫名字("小助手 …")　③ 追问接话(回复后窗口内、同一人继续问也接) |
| **语音提问** | 群里发**语音**也能听懂:定位本机 SILK 缓存 → silk-wasm 解码 → 火山引擎 ASR 转文字 → 当普通消息处理(@/名字/追问全适用) |
| **按本人权限查 ERP** | 谁问就以谁的身份查 ERP(OBO 身份透传),**回复内容受该人真实权限约束,不越权**;认不出身份则不返回敏感数据 |
| **主动触达** | 主动私信某人(经 ERP 代发,无 24h 会话窗限制)/ 群播报(智能机器人定向推送,物理上不串群) |
| **Web 控制台** | 群、智能机器人、MCP、定时任务、全局设置、报表 —— 全部网页配置 |

---

## 架构

```mermaid
flowchart LR
  WX[企业微信客户端<br/>本地加密 DB] -->|① 解密轮询·读全量| READ[解密读取层<br/>wxSQLite3 codec + WAL 合并]
  WX -->|② 被 @ 消息| WS[智能机器人长连接<br/>openws]
  VOICE[语音消息] -->|本机 SILK 缓存| SILK[silk-wasm 解码] --> ASR[火山引擎 ASR]
  READ --> CORE
  WS --> CORE
  ASR --> CORE
  CORE[机器人核心<br/>门控 / 名字唤醒 / 追问] --> AGENT[LLM Agent<br/>工具循环 + MCP]
  AGENT -->|按发起人身份 OBO| ERP[(ERP 平台<br/>platform.tegene.com)]
  AGENT --> OUT{回复}
  OUT -->|群内·定向| WS
  OUT -->|群内·兜底| HOOK[群机器人 webhook]
  OUT -->|私信本人·代发| ERP
```

**三条消息通道,互补:**

| 通道 | 用途 | 机制 |
|---|---|---|
| 读 | 读群里**全量**消息(含非@) | 本地解密轮询 message.db |
| 收 @ | 收"被@机器人"的消息 | 官方智能机器人长连接 |
| 发 | 回复 / 主动推 | 智能机器人定向推 · 群机器人 webhook · ERP 代发私信 |

> 企微的"可信 IP"限制:写消息/拉媒体需企业白名单 IP。本机 bot 不在白名单,故**私信/解析 userid 等写操作经 ERP 服务器代发**(ERP 在白名单内)。

---

## 技术栈
- **后端**:NestJS BFF · `node:sqlite` · 自研 wxSQLite3 AES-128-CBC codec(+WAL 合并)· silk-wasm(语音解码)· 火山引擎大模型录音文件极速版 ASR
- **前端**:Vue 3 + Vben Admin 5 + Ant Design Vue(按权限动态生成菜单/路由)
- **平台**:pnpm + Turbo monorepo;模块化(`module.manifest.ts` 声明即接入,平台自动挂载 API/事件/迁移/MCP/CLI)
- **存储/鉴权**:PostgreSQL · Logto(OIDC + M2M)· Casbin RBAC

---

## 目录结构
```
wecom-bot/
├─ modules/wecom-bot/         机器人模块(本仓库的业务核心)
│  └─ src/
│     ├─ decrypt/             wxsqlite(codec) · reader(读全量) · voice(SILK 定位+解码)
│     ├─ channels/            aibot(智能机器人长连接) · webhook · poller(轮询)
│     ├─ agent/               loop(Agent) · mcp · service-token(M2M) · notify(私信) · volc-asr(语音)
│     └─ core/                settings(配置) · registry(群/机器人/MCP/任务)
├─ platform/bff/              NestJS BFF(统一鉴权 + 模块宿主)
├─ platform/shell/            Vben 前端门户(实际 app 在 apps/web-antd)
├─ scripts/wecom-key/         解密 key 提取工具(Python)+ 说明
└─ docs/                      架构 / 模块模型 / 契约规范
```

---

## 快速启动
```bash
# 1) 基础设施(PostgreSQL 等)
cp .env.example .env
pnpm infra:up

# 2) 后端 BFF(:8789)
cp platform/bff/.env.example platform/bff/.env
pnpm install
BFF_PORT=8789 pnpm --filter @platform/bff dev

# 3) 前端控制台(:7500)—— shell 是独立 monorepo,依赖单独装
pnpm -C platform/shell install
BFF_TARGET=http://localhost:8789 pnpm -C platform/shell/apps/web-antd vite --mode development --port 7500
```
打开 http://localhost:7500(开发态免登录,直接进控制台)。`.env` 怎么填见每个目录下的 `.env.example`。

---

## 全部配置都在 Web 控制台
> **改机器人行为不用动代码、不用碰 `.env`,网页点一点即可。**

| 页面 | 配什么 |
|---|---|
| **设置** | 见下方分区表 |
| **群管理** | 每群:人设 / 知识库 / webhook / 回复模式 / chatid / 名字唤醒 / 追问开关 |
| **智能机器人** | 官方智能机器人 BotID + Secret(被@回复 + 主动推) |
| **MCP** | 接 MCP server(如 ERP 工具),可开"身份透传(OBO)" |
| **定时任务** | 日报 / MCP 查询 / 群播报(cron) |
| **报表** | 群日报 |

**「设置」页分区:**

| 分区 | 关键项 |
|---|---|
| LLM | Base URL · API Key · 模型 |
| 企微解密 | **数据目录** · **解密 Key(hex)** |
| 全局 | 兜底人设 · 触发前缀 · **机器人名字** · 忽略发送者(防环) |
| 限流与长消息 | 每分钟上限(webhook 限 20/分)· 长消息处理 |
| 内容安全与联网 | 关键词打码 · 联网搜索 |
| Agent | 最大工具轮次 · 工具超时 |
| 进阶 | 上下文长度 · HTTP 代理 · 日志级别 · **语音识别开关 + 火山引擎密钥** |
| ERP 服务账号 | M2M(Logto client_credentials)· **ERP API 基址** |

> 机密字段(API Key / Secret / 解密 Key / 火山 Token)在页面上**掩码显示**,留空即不改。

---

## 解密 Key 怎么获取
企微本地库是加密的,需要一把 **16 字节** key 才能解。这把 key **藏在企微客户端进程内存里,每次企微重启会变**。

**提取(二选一,详细步骤见 [`scripts/wecom-key/`](scripts/wecom-key/README.md)):**

- **Windows(推荐,稳定,无需关 SIP)**:管理员 cmd 跑 `python wecom_extract_key_windows.py`,扫描 `WXWork.exe` 内存,输出 `KEY=<32位hex>`。
- **macOS 本机(较折腾)**:`sudo python3 wecom_extract_key.py`;但加固运行时需 **关 SIP 或重签企微.app**,所以多在 Windows(可用 Parallels)侧提取。

**填到哪**:Web 控制台 → 设置 → 企微解密 → "解密 Key";同页配"数据目录"。也可用 `WECOM_KEY_FILE` 文件方式(bot 每轮重读,便于定时轮换)。

> ⚠️ key 必须对应"数据目录"所指的那个企微安装;企微重启后旧 key 失效,需重新提取。

---

## 语音识别配置(火山引擎)
1. 火山引擎控制台 → 语音技术 / 豆包语音 → 开通「**大模型录音文件识别(极速版)**」。
2. 拿密钥:新版控制台一个 **API Key**,或旧版 **AppID + Access Token**(别用"火山方舟 Ark"的 key)。
3. Web 控制台 → 设置 → 进阶 → 填密钥 + 打开"语音识别"开关。

> 链路全程在本机:本机 SILK 缓存 → silk-wasm 解码 16k → 火山 ASR(公网 HTTP,不受企微可信 IP 限制)。

---

## 端口
| 服务 | 端口 |
|---|---|
| BFF | 8789 |
| 前端控制台 | 7500 |
| PostgreSQL | 5432 |

---

## 安全与合规
- **密钥不入库**:`.env`(DB 密码 / 企微 Secret / M2M Secret / S3 / 火山 key)被 `.gitignore` 排除;clone 后照 `.env.example` 自行填。解密 key 也不进库。
- **解密仅限自有数据**:仅读取自有机器、自有账号的企微消息,不抓取他人、不外传第三方。
- **越权防护(fail-closed)**:ERP 查询走 OBO 身份透传,按发起人真实权限返回;认不出身份则不返回敏感数据。
