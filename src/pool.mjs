// Runs fn over items with at most `concurrency` calls in flight. Keeps input order.
// A thrown error becomes { ok: false, error } in that slot, so one failure does not stop the rest.
export async function mapPool(items, fn, concurrency = 8) {
  const out = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      try { out[i] = await fn(items[i], i); } catch (error) { out[i] = { ok: false, error: String(error?.message || error) }; }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
  return out;
}
