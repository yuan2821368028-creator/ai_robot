import { z } from "zod";
import { ModuleManifestSchema } from "./schema.js";

export * from "./schema.js";

/**
 * 由 zod schema 推断的规范类型——类型与校验单一来源。
 * 用 z.input：模块是「作者方」，带 .default() 的字段(schedules/subscribes 等)可省略；
 * registry 推入的是未经 parse 的原始 manifest，故运行时这些字段本就可能为 undefined，消费侧需自行兜底。
 */
export type ModuleManifest = z.input<typeof ModuleManifestSchema>;

/** 校验单个 manifest，返回标准化结果 */
export function validateManifest(input: unknown):
  | { ok: true; manifest: ModuleManifest }
  | { ok: false; errors: string[] } {
  const r = ModuleManifestSchema.safeParse(input);
  if (r.success) return { ok: true, manifest: r.data };
  return {
    ok: false,
    errors: r.error.issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`),
  };
}

/** 跨模块唯一性校验：id / mcpTool.name / 事件名 全局唯一 */
export function checkGlobalUniqueness(manifests: ModuleManifest[]): string[] {
  const errors: string[] = [];
  const seen = (label: string, values: string[]) => {
    const counts = new Map<string, number>();
    for (const v of values) counts.set(v, (counts.get(v) ?? 0) + 1);
    for (const [v, n] of counts) if (n > 1) errors.push(`${label} 重复: ${v} (${n} 次)`);
  };
  seen("模块 id", manifests.map((m) => m.id));
  seen("MCP 工具名", manifests.flatMap((m) => m.mcpTools.map((t) => t.name)));
  seen("发布事件名", manifests.flatMap((m) => (m.events.publishes ?? []).map((e) => e.name)));
  return errors;
}
