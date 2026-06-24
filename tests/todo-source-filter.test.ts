import assert from "node:assert/strict";
import { test } from "node:test";

import { filterTodoSourcesByModules } from "../platform/shell/apps/web-antd/src/views/todo/source-filter.ts";

test("filters todo sources for modules that are not mounted", () => {
  const sources = [
    { key: "approval" },
    { key: "pms", requiredModule: "pms" },
    { key: "procurement", requiredModule: "procurement" },
  ];

  assert.deepEqual(filterTodoSourcesByModules(sources, ["procurement"]), [
    { key: "approval" },
    { key: "procurement", requiredModule: "procurement" },
  ]);
});
