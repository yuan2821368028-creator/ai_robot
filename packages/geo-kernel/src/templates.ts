/**
 * Jinja2 模板移植（nunjucks）。问题模板与 judge 模板原样取自 EngineSeen。
 * 过滤器：brand_cn(slug→中文名，查不到回退 slug)、category_natural(品类 slug→自然语言)。
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import nunjucks from "nunjucks";
import { load } from "js-yaml";
import type { EngineBrand, Question, QuestionSet } from "./domain.js";

const DATA_DIR = join(dirname(fileURLToPath(import.meta.url)), "..", "data");

const SUB_CATEGORY_NATURAL: Record<string, string> = {
  tea_drinks: "新茶饮",
  beverage: "无糖饮料",
  coffee: "现磨咖啡",
  outdoor_apparel: "户外/防晒服饰",
  cosmetics: "国货美妆",
  lifestyle_retail: "生活方式集合店",
  sportswear: "运动品牌",
  smartphone: "智能手机",
  drone: "无人机",
  charger: "充电器/移动电源",
  smart_home: "智能家居清洁电器",
  imaging: "运动/全景相机",
  home_appliance: "大家电",
  ev: "新能源汽车",
  battery: "动力电池",
};

/** 每次渲染新建 env，把 brand_cn 的名称表闭包进去（避免共享可变状态的并发竞态）。 */
function renderTemplate(src: string, ctx: object, nameLookup: Record<string, string>): string {
  const env = new nunjucks.Environment(null, { autoescape: false, trimBlocks: true, lstripBlocks: true });
  env.addFilter("brand_cn", (slug: string) => nameLookup[slug] ?? slug);
  env.addFilter("category_natural", (sc: string) => SUB_CATEGORY_NATURAL[sc] ?? sc);
  return env.renderString(src, ctx).trim();
}

let cachedQuestions: QuestionSet | null = null;

export function loadQuestionSet(): QuestionSet {
  if (cachedQuestions) return cachedQuestions;
  cachedQuestions = load(readFileSync(join(DATA_DIR, "questions.yaml"), "utf8")) as QuestionSet;
  return cachedQuestions;
}

export function getQuestion(questionId: string): Question {
  const q = loadQuestionSet().questions.find((x) => x.id === questionId);
  if (!q) throw new Error(`question not found: ${questionId}`);
  return q;
}

let cachedSystemPrompt: string | null = null;

export function loadSystemPrompt(promptId = "system_v1"): string {
  if (cachedSystemPrompt) return cachedSystemPrompt;
  cachedSystemPrompt = readFileSync(join(DATA_DIR, "system_prompts", `${promptId}.txt`), "utf8").trim();
  return cachedSystemPrompt;
}

const judgeTemplateCache = new Map<string, string>();

function loadJudgeTemplate(dimension: string): string {
  let t = judgeTemplateCache.get(dimension);
  if (!t) {
    t = readFileSync(join(DATA_DIR, "scoring_prompts", `${dimension}.j2`), "utf8");
    judgeTemplateCache.set(dimension, t);
  }
  return t;
}

export function renderQuestionPrompt(question: Question, brand: EngineBrand, nameLookup: Record<string, string>): string {
  return renderTemplate(question.template, { brand }, nameLookup);
}

export function renderJudgePrompt(
  dimension: string,
  brand: EngineBrand,
  question: Question,
  response: string,
  nameLookup: Record<string, string>,
): string {
  return renderTemplate(loadJudgeTemplate(dimension), { brand, question, response }, nameLookup);
}

/** 由品牌集合构建 slug→cn 名称表（供 brand_cn 解析竞品）。 */
export function buildNameLookup(brands: EngineBrand[]): Record<string, string> {
  const m: Record<string, string> = {};
  for (const b of brands) m[b.id] = b.cn;
  return m;
}
