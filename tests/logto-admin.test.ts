import assert from "node:assert/strict";
import { afterEach, test } from "node:test";

import { LogtoAdminService } from "../platform/bff/src/admin/logto-admin.service.ts";

const originalEnv = { ...process.env };
const originalFetch = globalThis.fetch;

afterEach(() => {
  process.env = { ...originalEnv };
  globalThis.fetch = originalFetch;
});

test("Logto readonly admin views return empty lists when M2M credentials are missing", async () => {
  delete process.env.LOGTO_M2M_APP_ID;
  delete process.env.LOGTO_M2M_APP_SECRET;
  globalThis.fetch = (() => {
    throw new Error("fetch should not be called without Logto M2M credentials");
  }) as typeof fetch;

  const svc = new LogtoAdminService();

  assert.deepEqual(await svc.clients(), []);
  assert.deepEqual(await svc.loginLogs(), []);
});
