/** 小工具：退避重试 + 并发闸。复刻 EngineSeen tenacity 重试与 asyncio.Semaphore 限速。 */

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

/** 指数退避重试。返回 { value, retries }（retries=首次之外的重试次数）。全失败抛最后一次异常。 */
export async function retryAsync<T>(
  fn: () => Promise<T>,
  opts: { attempts: number; minMs: number; maxMs: number },
): Promise<{ value: T; retries: number }> {
  let lastErr: unknown;
  for (let i = 0; i < opts.attempts; i++) {
    try {
      return { value: await fn(), retries: i };
    } catch (e) {
      lastErr = e;
      if (i < opts.attempts - 1) await sleep(Math.min(opts.maxMs, opts.minMs * 2 ** i));
    }
  }
  throw lastErr;
}

/** 并发上限地映射（同时最多 limit 个在跑）。 */
export async function mapLimit<T, R>(
  items: T[],
  limit: number,
  fn: (item: T, idx: number) => Promise<R>,
): Promise<R[]> {
  const out = new Array<R>(items.length);
  let next = 0;
  async function worker(): Promise<void> {
    for (;;) {
      const i = next++;
      if (i >= items.length) return;
      out[i] = await fn(items[i]!, i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, () => worker()));
  return out;
}
