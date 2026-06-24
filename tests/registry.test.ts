import assert from "node:assert";
import { test } from "node:test";

import { loadManifests } from "../platform/bff/src/modules/registry.ts";

test("医疗 starter 默认不装载 GEO 具体业务模块", async () => {
  const manifests = await loadManifests(true);
  const ids = manifests.map((m) => m.id).sort();

  assert.deepEqual(ids.filter((id) => ["brand", "diagnose", "engine"].includes(id)), []);
  assert.ok(ids.includes("medical-org"));
  assert.ok(ids.includes("integration"));
  assert.ok(ids.includes("ai-assist"));
});
