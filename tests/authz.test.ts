import assert from "node:assert";
import { test } from "node:test";

import { can, createEnforcer } from "@platform/authz";

// 平台 RBAC 判定核心（Casbin）。权限闭环的命门，必须有回归保护。
// can(enforcer, sub, dom, obj, act) —— 策略列序为 (sub, dom, obj, act, scope)。
const DOM = "default";

test("admin 通配：放行任意资源:动作", async () => {
  const e = await createEnforcer(); // 默认策略 p, admin, *, *, *, all
  assert.equal(await can(e, "admin", DOM, "pms:project", "read"), true);
  assert.equal(await can(e, "admin", DOM, "hr:goal", "delete"), true);
});

test("未授权主体：一律拒绝", async () => {
  const e = await createEnforcer();
  assert.equal(await can(e, "nobody", DOM, "pms:project", "read"), false);
});

test("用户经角色绑定继承 admin 通配", async () => {
  const e = await createEnforcer();
  await e.addGroupingPolicy("u1", "admin", DOM);
  assert.equal(await can(e, "u1", DOM, "pms:project", "read"), true);
});

test("普通角色：仅放行声明的权限，越权被拒", async () => {
  const e = await createEnforcer("p, viewer, default, pms:project, read, self\n");
  await e.addGroupingPolicy("u2", "viewer", DOM);
  assert.equal(await can(e, "u2", DOM, "pms:project", "read"), true);
  assert.equal(await can(e, "u2", DOM, "pms:project", "delete"), false);
  assert.equal(await can(e, "u2", DOM, "hr:goal", "read"), false);
});
