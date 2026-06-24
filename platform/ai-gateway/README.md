# platform/ai-gateway（占位）

统一 AI 网关。架构上属**阶段 3 横切**（见 `docs/platform-architecture.md` 第三层⑤、`docs/ROADMAP.md` §5），当前仅为**空占位服务**，不实现业务逻辑。

## 规划职责
- **MCP 工具聚合**：汇总各模块 `module.manifest.ts` 的 `mcpTools`，对 Agent 暴露统一工具清单。
- **模型路由**：模型无关，重推理走大模型、高频窄任务走小模型。
- **Agent 编排** + **RAG/向量检索**（跨域问数）。
- **护栏 / 评测 / 成本**：高风险动作二次确认，复用同一套 RBAC，全程留痕。

## 运行
```bash
pnpm --filter @platform/ai-gateway dev   # :8790
```
- `GET /health`、`GET /api/ai/mcp/tools`（占位）、`GET /api/ai/chat`（占位）。
