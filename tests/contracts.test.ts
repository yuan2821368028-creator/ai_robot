import assert from "node:assert";
import { test } from "node:test";

import { validateManifest } from "@platform/contracts";

import { manifest as demo } from "../modules/demo/module.manifest.ts";
import { manifest as aiAssist } from "../modules/ai-assist/module.manifest.ts";
import { manifest as integration } from "../modules/integration/module.manifest.ts";
import { manifest as medicalOrg } from "../modules/medical-org/module.manifest.ts";

// 契约校验是「契约即治理」的门禁，回归保护其接受合法、拒绝非法。

test("接受真实模块 manifest（demo）", () => {
  const r = validateManifest(demo);
  assert.equal(r.ok, true, r.ok ? "" : JSON.stringify((r as { errors: unknown }).errors));
});

test("接受联睿医疗 starter 的 1/2/6/7 模块 manifest", () => {
  for (const manifest of [demo, medicalOrg, integration, aiAssist]) {
    const r = validateManifest(manifest);
    assert.equal(r.ok, true, r.ok ? "" : JSON.stringify((r as { errors: unknown }).errors));
  }
});

test("拒绝非法 manifest（缺字段 / id 非 kebab-case）", () => {
  const r = validateManifest({ id: "Bad Id!", name: "x" });
  assert.equal(r.ok, false);
});

test("拒绝空对象", () => {
  const r = validateManifest({});
  assert.equal(r.ok, false);
});
