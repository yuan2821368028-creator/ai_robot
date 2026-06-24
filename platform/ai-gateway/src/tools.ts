import { existsSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { tool, jsonSchema } from "ai";
import { z } from "zod";

const BFF = process.env.BFF_URL ?? "http://localhost:8787";
const ROOT = resolve(import.meta.dirname, "../../.."); // platform/ai-gateway/src → 仓库根
const MODULES_DIR = join(ROOT, "modules");
const ONYX_URL = process.env.ONYX_URL;
const ONYX_API_KEY = process.env.ONYX_API_KEY;

const slug = (s: string) => s.replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_|_$/g, "");

/**
 * 以「当前用户身份」调平台 BFF：透传调用方的 Authorization。
 * BFF 模块宿主据此做 Casbin + 数据范围，返回的数据已是该用户可见范围。命门：绝不用服务账号。
 */
async function bffGet(path: string, userAuth: string): Promise<unknown> {
  const r = await fetch(`${BFF}${path}`, {
    headers: userAuth ? { Authorization: userAuth } : {},
  });
  const j = (await r.json().catch(() => null)) as { code?: number; data?: unknown } | null;
  if (!r.ok) {
    return { error: true, status: r.status, message: (j as { message?: string })?.message ?? "请求失败" };
  }
  return j && typeof j === "object" && "data" in j ? j.data : j;
}

// ---------------- 手写工具（PMS 示例 + 知识库） ----------------

function pmsTools(userAuth: string) {
  return {
    pms_overview: tool({
      description:
        "查询【当前用户可见范围内】的项目概览统计（总数、各状态数量、平均进度、风险数、按客户分布等）。无需参数。",
      parameters: strictParams(z.object({})),
      execute: async () => bffGet("/api/pms/overview", userAuth),
    }),

    pms_list_projects: tool({
      description:
        "查询【当前用户可见的】项目列表，可按关键字/状态/客户/类型过滤。返回项目数组。用户问“我的项目”“有哪些延期/进行中的项目”等用它。",
      parameters: strictParams(
        z.object({
          keyword: z.string().nullable().describe("项目名称或编号关键字；无则传 null"),
          status: z
            .string()
            .nullable()
            .describe("项目状态：draft 草稿 / active 进行中 / delivering 交付中 / closed 已结项；无则传 null"),
          customer: z.string().nullable().describe("客户名称；无则传 null"),
          projectType: z.string().nullable().describe("项目类型；无则传 null"),
        }),
      ),
      execute: async (args: Record<string, string | null>) => {
        const qs = new URLSearchParams();
        for (const k of ["keyword", "status", "customer", "projectType"]) {
          const v = args?.[k];
          if (v) qs.set(k, String(v));
        }
        return bffGet(`/api/pms/projects?${qs.toString()}`, userAuth);
      },
    }),

    // 写操作（创建项目等）已统一改为从模块 manifest 的 aiWrite 路由自动生成「无 execute」写工具，
    // 走通用确认卡片，见 scanAutoTools / writeToolManifest。
  };
}

/** 知识库检索工具（只读）。MVP：服务 key + 全员组织内可读；按部门/文档级隔离后续接 Onyx EE。 */
function knowledgeTool() {
  return tool({
    description:
      "在企业知识库（制度/SOP/方案/文档）里语义检索。用户问“…的流程/规范/方案/标准是什么”、要查文档时用它。返回相关片段。",
    parameters: strictParams(z.object({ query: z.string().describe("检索问题或关键词") })),
    execute: async (args: Record<string, string | null>) => {
      try {
        const query = String(args?.query ?? "");
        const r = await fetch(`${ONYX_URL}/api/search`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            ...(ONYX_API_KEY ? { Authorization: `Bearer ${ONYX_API_KEY}` } : {}),
          },
          body: JSON.stringify({ query }),
        });
        const j = (await r.json().catch(() => null)) as { results?: unknown } | null;
        return r.ok ? (j?.results ?? j ?? []) : { error: true, status: r.status };
      } catch (e) {
        return { error: true, message: (e as Error).message };
      }
    },
  });
}

// ---------------- A2：从模块 manifest 自动生成工具（读 + 写） ----------------

interface AutoToolDef {
  name: string;
  description: string;
  method: string;
  path: string;
  kind: "read" | "write";
  schema: z.ZodTypeAny;
}

let autoDefsCache: AutoToolDef[] | null = null;

/**
 * 扫描各模块的 src/api/index.ts 自动生成工具：
 * - 读：GET + 声明了 input zod schema → 直接执行的只读工具（透传 token 调 BFF）。
 * - 写：POST/PUT/PATCH + input + aiWrite:true → 「无 execute」写工具，走 human-in-the-loop
 *   （门户弹确认卡片、确认后由门户调 BFF；端点信息见 writeToolManifest）。
 * 只扫一次（缓存）；权限照常由 BFF 宿主裁决。
 */
async function scanAutoTools(): Promise<AutoToolDef[]> {
  if (autoDefsCache) return autoDefsCache;
  const defs: AutoToolDef[] = [];
  if (existsSync(MODULES_DIR)) {
    for (const d of readdirSync(MODULES_DIR)) {
      if (d.startsWith("_") || d.startsWith(".")) continue;
      const dir = join(MODULES_DIR, d);
      if (!statSync(dir).isDirectory()) continue;
      try {
        const mani = await import(join(dir, "module.manifest.ts"));
        const m = mani.manifest;
        const api = await import(join(dir, "src", "api", "index.ts"));
        const capDesc = new Map<string, string>(
          (m.capabilities ?? []).map((c: { id: string; description: string }) => [c.id, c.description]),
        );
        for (const r of (api.apiRoutes ?? []) as Array<{
          method: string;
          path: string;
          capability: string;
          input?: z.ZodTypeAny;
          aiWrite?: boolean;
        }>) {
          const isRead = r.method === "GET" && !!r.input;
          const isWrite =
            (r.method === "POST" || r.method === "PUT" || r.method === "PATCH") && !!r.input && !!r.aiWrite;
          if (!isRead && !isWrite) continue;
          // 读工具名按 path（保持向后兼容）；写工具名前缀 method，避免与同 path 的 GET 工具重名。
          const name =
            r.method === "GET"
              ? `${slug(m.id)}_${slug(r.path)}`
              : `${slug(m.id)}_${r.method.toLowerCase()}_${slug(r.path)}`;
          defs.push({
            name,
            description: capDesc.get(r.capability) ?? `操作 ${m.name} 的数据`,
            method: r.method,
            path: r.path,
            kind: isWrite ? "write" : "read",
            schema: r.input!,
          });
        }
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error(`[ai-gateway] 扫描模块 ${d} 工具失败：`, (e as Error).message);
      }
    }
  }
  autoDefsCache = defs;
  const reads = defs.filter((x) => x.kind === "read").length;
  // eslint-disable-next-line no-console
  console.log(`🧰 自动生成 ${reads} 个只读工具 + ${defs.length - reads} 个写工具`);
  return defs;
}

/** 取 ZodObject 的 [字段名, 描述] 列表（兼容 nullable/optional 包装）。 */
function zodFields(schema: z.ZodTypeAny): Array<[string, string]> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const def: any = (schema as any)?._def;
  const shape = typeof def?.shape === "function" ? def.shape() : def?.shape;
  if (!shape) return [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return Object.entries(shape).map(([k, v]: [string, any]) => {
    const desc = v?.description ?? v?._def?.description ?? v?._def?.innerType?._def?.description ?? "";
    return [k, desc];
  });
}

/**
 * 上游模型(relay)强制 strict 函数模式：`required` 必须含 properties 全部键。
 * 自动工具的过滤/路径参数 BFF 一律按 query string 解析，故统一表示为「string 或 null、且全部 required」——
 * 既满足 strict，又允许模型用 null 表示「不传该过滤」（execute 已跳过 null/空）。
 */
function strictParams(schema: z.ZodTypeAny) {
  const fields = zodFields(schema);
  const properties: Record<string, unknown> = {};
  for (const [k, desc] of fields) {
    properties[k] = { type: ["string", "null"], description: desc };
  }
  return jsonSchema<Record<string, string | null>>({
    type: "object",
    properties,
    required: fields.map(([k]) => k),
    additionalProperties: false,
  });
}

function autoTool(def: AutoToolDef, userAuth: string) {
  // 写工具：故意不提供 execute → AI SDK 把调用以「待确认」流到门户，确认后门户调 BFF 落库。
  if (def.kind === "write") {
    return tool({ description: def.description, parameters: strictParams(def.schema) });
  }
  return tool({
    description: def.description,
    parameters: strictParams(def.schema),
    execute: async (args: Record<string, string | null>) => {
      let path = def.path;
      const qs = new URLSearchParams();
      for (const [k, v] of Object.entries(args ?? {})) {
        if (v === null || v === undefined || v === "") continue;
        if (path.includes(`:${k}`)) path = path.replace(`:${k}`, encodeURIComponent(String(v)));
        else qs.set(k, String(v));
      }
      const q = qs.toString();
      return bffGet(`/api${path}${q ? `?${q}` : ""}`, userAuth);
    },
  });
}

/** 写工具清单（给门户：工具名 → 落库端点 + 说明）。门户据此渲染通用确认卡片并调对应 BFF 写接口。 */
export async function writeToolManifest(): Promise<
  Array<{ name: string; method: string; path: string; description: string }>
> {
  const defs = await scanAutoTools();
  return defs
    .filter((d) => d.kind === "write")
    .map((d) => ({ name: d.name, method: d.method, path: d.path, description: d.description }));
}

/** 工具集 = 手写（PMS 读/知识库）+ 各模块自动生成的读/写工具。userAuth 由 /ai/chat 透传。 */
export async function buildTools(userAuth: string) {
  // 读工具（带 execute）与写工具（无 execute）的 Tool 类型不同，AI SDK 的联合难以精确标注；
  // 放宽为 any（运行时由 streamText 消费，已冒烟验证 106 工具）。
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const tools: Record<string, any> = {
    ...pmsTools(userAuth),
    ...(ONYX_URL ? { search_knowledge: knowledgeTool() } : {}),
  };
  for (const def of await scanAutoTools()) {
    if (tools[def.name]) continue; // 手写优先，避免重名
    tools[def.name] = autoTool(def, userAuth);
  }
  return tools;
}
