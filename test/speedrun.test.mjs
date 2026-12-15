import { test } from "node:test";
import assert from "node:assert/strict";
import { summarize, byModel, runSpeed, toLead } from "../src/speedrun.mjs";

test("summarize gives mean, median and p90", () => {
  assert.deepEqual(summarize([100, 300, 200, 400]), { calls: 4, meanMs: 250, medianMs: 250, p90Ms: 370, minMs: 100, maxMs: 400 });
  assert.equal(summarize([]), null);
});

test("byModel groups calls by the model auto picked, fastest first", () => {
  const rows = byModel([
    { ms: 300, servedBy: "slow" }, { ms: 100, servedBy: "fast" }, { ms: 120, servedBy: "fast" },
  ]);
  assert.deepEqual(rows.map((r) => [r.model, r.calls, r.meanMs]), [["fast", 2, 110], ["slow", 1, 300]]);
});

test("runSpeed records each call's model and time through a stand-in ranker", async () => {
  const ranker = {
    model: "auto",
    ask: async () => { await new Promise((r) => setTimeout(r, 5)); return { ok: true, servedBy: "m1", retried: false }; },
  };
  const issues = [{ url: "u1", title: "a $50", body: "", labels: ["💎 Bounty"] }, { url: "u2", title: "b $50", body: "", labels: [] }];
  const run = await runSpeed({ ranker, issues });
  assert.equal(run.calls.length, 2);
  assert.equal(run.valid, 2);
  assert.ok(run.calls.every((c) => c.servedBy === "m1" && c.ms >= 4));
  assert.deepEqual(toLead(issues[0]).reward, { amount: 50, currency: "USD" });
});
