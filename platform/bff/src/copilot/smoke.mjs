/**
 * Copilot BFF 冒烟脚本（人工跑，非 CI）。
 *
 * 顺序打 6 个端点，验证一条会话的完整生命周期：
 *   1. POST   /api/copilot/conversations              建会话
 *   2. GET    /api/copilot/conversations              列表（应含新建的）
 *   3. POST   /api/copilot/conversations/:id/messages 追加一条消息
 *   4. GET    /api/copilot/conversations/:id/messages 取消息（应含刚追加的）
 *   5. PUT    /api/copilot/conversations/:id          改名
 *   6. DELETE /api/copilot/conversations/:id          删除（收尾，不留脏数据）
 *
 * 需要一个有效用户 token（Bearer），从环境变量 COPILOT_SMOKE_TOKEN 读。
 * BFF 地址从 BFF_URL 读，默认 http://localhost:8787。
 *
 * 跑法：
 *   COPILOT_SMOKE_TOKEN=<jwt> node platform/bff/src/copilot/smoke.mjs
 *   # 或自定义 BFF：
 *   BFF_URL=http://localhost:8787 COPILOT_SMOKE_TOKEN=<jwt> node platform/bff/src/copilot/smoke.mjs
 *
 * 退出码：全绿 0；任一步失败 1。
 */

const BASE = (process.env.BFF_URL ?? 'http://localhost:8787').replace(/\/$/, '');
const TOKEN = process.env.COPILOT_SMOKE_TOKEN;

if (!TOKEN) {
  console.log('[skip] 需设 token：COPILOT_SMOKE_TOKEN=<bearer-jwt> node platform/bff/src/copilot/smoke.mjs');
  process.exit(0);
}

let step = 0;
async function call(method, path, body) {
  step += 1;
  const url = `${BASE}/api${path}`;
  const res = await fetch(url, {
    method,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!res.ok) {
    throw new Error(
      `step ${step} ${method} ${path} -> HTTP ${res.status} ${res.statusText}\n  body: ${text.slice(0, 500)}`,
    );
  }
  // BFF 统一信封 {code,data,message}；code !== 0 视为失败。
  if (json && typeof json === 'object' && 'code' in json && json.code !== 0) {
    throw new Error(`step ${step} ${method} ${path} -> envelope code=${json.code} message=${json.message}`);
  }
  const data = json && typeof json === 'object' && 'data' in json ? json.data : json;
  console.log(`  [ok] step ${step} ${method} ${path}`);
  return data;
}

async function main() {
  console.log(`Copilot smoke -> ${BASE}/api/copilot`);

  // 1. 建会话
  const created = await call('POST', '/copilot/conversations', { title: `smoke-${Date.now()}` });
  const id = created?.id;
  if (!id) throw new Error('step 1 未返回会话 id');
  console.log(`     conversationId = ${id}`);

  // 2. 列表，确认能查到
  const list = await call('GET', '/copilot/conversations');
  if (!Array.isArray(list) || !list.some((c) => c.id === id)) {
    throw new Error('step 2 列表中未找到刚建的会话');
  }

  // 3. 追加一条用户消息
  const appended = await call('POST', `/copilot/conversations/${id}/messages`, {
    role: 'user',
    content: 'smoke test message',
    parts: null,
  });
  if (!appended?.id) throw new Error('step 3 未返回 message id');

  // 4. 取消息，确认刚追加的在里面
  const msgs = await call('GET', `/copilot/conversations/${id}/messages`);
  if (!Array.isArray(msgs) || !msgs.some((m) => m.id === appended.id)) {
    throw new Error('step 4 消息列表中未找到刚追加的消息');
  }

  // 5. 改名
  await call('PUT', `/copilot/conversations/${id}`, { title: 'smoke-renamed' });

  // 6. 删除（收尾）
  await call('DELETE', `/copilot/conversations/${id}`);

  console.log('\n[pass] 6 端点全部通过');
}

main().catch((err) => {
  console.error(`\n[fail] ${err.message}`);
  process.exit(1);
});
