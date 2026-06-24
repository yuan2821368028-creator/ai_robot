# platform/ —— 平台地基服务

一次性建设、所有模块共用的底座。当前为阶段 0 骨架。

| 目录 | 职责 | 状态 |
|---|---|---|
| `bff/` | 门户 BFF / 网关编排（NestJS）：模块注册表 `/api/modules`、`/api/me`、`/api/me/permissions`（Casbin） | 🟢 闭环骨架 |
| `authz/` | 集中授权（node-casbin）：RBAC/数据级，权限由 manifest 注册 | 🟢 模型 + 判定骨架 |
| `shell/` | 门户外壳（Vue3+Vite+Module Federation Host）：Logto 登录/回调、按权限动态菜单、远程加载、Copilot 侧栏 | 🟢 可跑骨架 |
| `identity/` | 统一身份（Logto 应用/资源 + 企业微信 OAuth2 连接器 + seed 脚本） | 🟢 配置 + seed 骨架 |
| `approval/` | 审批中心（XState 内核 + bpmn-js 可视化） | ⏳ 待建 |
| `file/` | 文件服务（鉴权/预签名/元数据，后端接 SeaweedFS） | ⏳ 待建 |
| `notify/` | 通知中心（企业微信/邮件/站内） | ⏳ 待建 |
| `audit/` | 审计日志 | ⏳ 待建 |
| `ai-gateway/` | 统一 AI 网关（MCP 聚合 + 模型路由 + Agent 编排 + 护栏/评测） | ⏳ 待建 |

> 仅 `bff/`、`authz/` 当前是 workspace 成员（有 package.json）；其余在对应增量建设时加入。装配规则见 `docs/module-manifest-spec.md` §7。
