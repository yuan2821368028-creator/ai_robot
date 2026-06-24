import test from "node:test";
import assert from "node:assert/strict";

import {
  formatConfigValue,
  isBooleanConfigKey,
  parseConfigValue,
} from "../platform/shell/apps/web-antd/src/views/system/params/config.ts";

test("AI floating assistant config is edited as a boolean switch", () => {
  assert.equal(isBooleanConfigKey("ui.ai.float.enabled"), true);
  assert.equal(formatConfigValue("ui.ai.float.enabled", true), true);
  assert.equal(formatConfigValue("ui.ai.float.enabled", "true"), true);
  assert.equal(parseConfigValue("ui.ai.float.enabled", true), true);
  assert.equal(parseConfigValue("ui.ai.float.enabled", false), false);
});

test("plain config values keep existing JSON-or-string behavior", () => {
  assert.equal(isBooleanConfigKey("platform.title"), false);
  assert.equal(formatConfigValue("platform.title", { name: "ERP" }), '{"name":"ERP"}');
  assert.deepEqual(parseConfigValue("platform.title", '{"x":1}'), { x: 1 });
  assert.equal(parseConfigValue("platform.title", "天工平台"), "天工平台");
});
