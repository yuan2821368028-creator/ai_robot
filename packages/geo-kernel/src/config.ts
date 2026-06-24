/** 引擎配置加载（纯 yaml，无 DB）。对应 EngineSeen loaders.load_engine_set / get_engine。 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { load } from "js-yaml";
import type { Engine, EngineSet } from "./types.js";

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "data");

let cached: EngineSet | null = null;

export function loadEngineSet(): EngineSet {
  if (cached) return cached;
  cached = load(readFileSync(join(DATA_DIR, "engines.yaml"), "utf8")) as EngineSet;
  return cached;
}

export function listEngineConfigs(): Engine[] {
  return loadEngineSet().engines;
}

export function getEngine(engineId: string): Engine {
  const e = loadEngineSet().engines.find((x) => x.id === engineId);
  if (!e) throw new Error(`engine not found: ${engineId}`);
  return e;
}

/**
 * OpenAI 兼容端点要的 model 名：剥掉 litellm 路由前缀 "provider/"。
 * 例：deepseek/deepseek-v4-pro → deepseek-v4-pro；openai/gpt-5.5 → gpt-5.5。
 */
export function wireModel(engine: Engine): string {
  const parts = engine.litellm_model.split("/");
  return parts.length > 1 ? parts.slice(1).join("/") : engine.litellm_model;
}
