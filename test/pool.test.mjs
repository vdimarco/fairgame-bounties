import { test } from "node:test";
import assert from "node:assert/strict";
import { mapPool } from "../src/pool.mjs";

test("mapPool keeps order and never runs more than the limit at once", async () => {
  let live = 0, peak = 0;
  const items = Array.from({ length: 30 }, (_, i) => i);
  const out = await mapPool(items, async (n) => {
    live += 1; peak = Math.max(peak, live);
    await new Promise((r) => setTimeout(r, 5 + (n % 3)));
    live -= 1;
    return n * 2;
  }, 8);
  assert.deepEqual(out, items.map((n) => n * 2));
  assert.equal(peak, 8);
});

test("mapPool turns a thrown error into a failed slot", async () => {
  const out = await mapPool([1, 2], async (n) => { if (n === 1) throw new Error("boom"); return n; });
  assert.deepEqual(out, [{ ok: false, error: "boom" }, 2]);
});
