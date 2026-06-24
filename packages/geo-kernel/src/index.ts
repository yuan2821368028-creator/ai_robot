/**
 * @geo/kernel —— GEO 算力内核（纯算力，无平台耦合）。
 * engine / diagnose / monitor / playbook 等模块共用：LLM 调用、扫描、5 维 LLM-as-Judge 评分、
 * 引擎/问题/prompt 配置加载。模块不准互相 import，但可共用本包（平台隔离铁律允许）。
 */
export * from "./types.js";
export * from "./domain.js";
export * from "./util.js";
export * from "./config.js";
export * from "./templates.js";
export * from "./llm.js";
export * from "./scan.js";
export * from "./scoring.js";
