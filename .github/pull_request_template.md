<!-- PR 标题建议: <type>(<module>): 一句话说清做了什么。例: feat(wms): 增加循环盘点 -->

## 改了什么 / Why
<!-- 一两句话说清这个 PR 解决什么问题、做了什么。reviewer 不该靠猜。 -->


## 影响范围
- 模块 / Module: <!-- wms / hr / pms / device-fleet / 底座 -->
- 关联 issue: <!-- #编号，没有可删 -->

## 自查清单（合并前逐项确认）
<!-- 打勾: [x] -->
- [ ] 只动了**自己模块**的目录（`modules/<m>/` + `views/<m>/` + `api/<m>.ts` + `router/routes/modules/<m>.ts`）
- [ ] **没有**改 `packages/sdk` / `packages/contracts` / `platform/bff` 等底座（需要新底座能力 → 先找底座 owner 加，不自助改）
- [ ] **没有**裸写 `platform_core.*` 表，跨底座一律走 `@platform/sdk` 端口（sql/withTx/notify/...）
- [ ] 写库 + 发事件在同一个 `withTx` 里（保证 outbox 原子，事件不丢）
- [ ] 新增/改的 DB 迁移是**追加新号**（没改动已应用过的迁移文件）
- [ ] 真密钥只进未追踪的 `.env`，**没**写进 `.env.development/production` 或代码
- [ ] 新增环境变量已同步补进 `.env.example`
- [ ] 本地四道门已过: `pnpm typecheck && pnpm contracts:check && pnpm test`（前端动了再跑 `pnpm --filter web-antd build`）

## 怎么验证 / How to test
<!-- reviewer 怎么自己验一遍。涉及 UI 的贴截图。 -->
