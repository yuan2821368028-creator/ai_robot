# __MODULE_NAME__ · 前端 remote

本目录是 __MODULE_NAME__ 模块的微前端 remote（Module Federation `expose`），由门户外壳按权限动态加载。

- 技术栈：Vue3 + Vite + Module Federation（沿用平台门户外壳约定）。
- 路由前缀：`/__MODULE_ID__`，菜单与可见性由 `module.manifest.ts` 声明、平台按权限渲染。
- 数据请求统一走平台 SDK（携带 token、自动鉴权），不直接 fetch。

> 由 gen:module 生成的占位说明。脚手架接入门户后在此放置 Vue 工程。
