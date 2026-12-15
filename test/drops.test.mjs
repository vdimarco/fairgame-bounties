import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkWorth, oneLine, CHECKS } from "../src/checks.mjs";
import { parseVerdict } from "../src/rank.mjs";
import { runScout } from "../src/scout.mjs";

const NOW = Date.parse("2026-12-14T00:00:00Z");
const good = { payer_real: "yes", still_open: "yes", active_attempts: 0, open_prs: 0, agent_can_do: "yes", effort_hours: 2, reward: 100, currency: "USD", reason: "Small fix." };

test("parseVerdict skips a <think> block before the JSON", () => {
  const r = parseVerdict("<think>let me see {not json}</think>\n" + JSON.stringify(good));
  assert.equal(r.ok, true);
  assert.equal(r.verdict.effort_hours, 2);
});

test("checkWorth drops unpriced and low-value leads with a one-line reason", () => {
  const crowd = { attempts: 0, claims: 0, openPrs: 0 };
  assert.match(checkWorth(null, crowd, 2).reason, /no reward stated/);
  const low = checkWorth({ amount: 10, currency: "USD" }, crowd, 4);
  assert.equal(low.ok, false);
  assert.match(low.reason, /2\.5 USD\/h/);
  assert.equal(checkWorth({ amount: 200, currency: "USD" }, crowd, 4).ok, true);
  assert.equal(checkWorth({ amount: 50, currency: "EUR" }, crowd, 4).ok, true); // unpriced currency is not scored
});

test("oneLine flattens and caps text", () => {
  assert.equal(oneLine("a\n\nb   c"), "a b c");
  assert.equal(oneLine(""), "no reason given");
  assert.equal(oneLine("x".repeat(300)).length, 200);
});

test("every dropped lead names one of the four checks and has a one-line reason", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fg-"));
  const base = { state: "open", assignees: [], comments_count: 0, body: "", updated_at: "", created_at: "" };
  const issues = [
    { ...base, url: "u1", repo: "o/dead", number: 1, title: "a $50", labels: ["💎 Bounty"] },
    { ...base, url: "u2", repo: "o/live", number: 2, title: "b $50", labels: ["💎 Bounty"], assignees: [{ login: "ann" }] },
    { ...base, url: "u3", repo: "o/live", number: 3, title: "c $500", labels: ["💎 Bounty"] },
    { ...base, url: "u4", repo: "o/live", number: 4, title: "d $500", labels: ["💎 Bounty"] },
    { ...base, url: "u5", repo: "o/live", number: 5, title: "no money", labels: ["💎 Bounty"] },
    { ...base, url: "u6", repo: "o/live", number: 6, title: "f $5", labels: ["💎 Bounty"] },
  ];
  await writeFile(join(dir, "s.json"), JSON.stringify({ issues }));
  const live = { full_name: "o/live", fork: false, archived: false, pushed_at: "2026-12-01T00:00:00Z", owner: { login: "o", type: "Organization" } };
  await writeFile(join(dir, "cache.json"), JSON.stringify({
    "o/dead": { repo: { ...live, full_name: "o/dead", archived: true }, paidCount: 3, doneCount: 0, openBounties: 0, lastPaidAt: "2026-12-01T00:00:00Z", checkedAt: NOW },
    "o/live": { repo: live, paidCount: 3, doneCount: 0, openBounties: 0, lastPaidAt: "2026-12-01T00:00:00Z", checkedAt: NOW },
  }));
  const gh = { comments: async () => [], timeline: async () => [], calls: () => 0 };
  const verdicts = { u3: { ...good, agent_can_do: "no", reason: "Needs\nhardware access." }, u4: good, u5: { ...good, reward: 0, currency: "" }, u6: { ...good, reward: 5 } };
  const ranker = { ready: true, rankAll: async (leads) => leads.map((l) => ({ ok: true, verdict: { ...verdicts[l.url] }, servedBy: "m", ms: 5 })) };
  const run = await runScout({ gh, ranker, sample: join(dir, "s.json"), cachePath: join(dir, "cache.json"), outDir: dir, briefTop: 0, log: () => {}, now: NOW });
  const byUrl = Object.fromEntries(run.dropped.map((d) => [d.url, d]));
  assert.equal(byUrl.u1.check, CHECKS.payer);
  assert.equal(byUrl.u2.check, CHECKS.open);
  assert.equal(byUrl.u3.check, CHECKS.agent);
  assert.equal(byUrl.u3.reason, "Needs hardware access.");
  assert.equal(byUrl.u5.check, CHECKS.worth);
  assert.equal(byUrl.u6.check, CHECKS.worth);
  for (const d of run.dropped) { assert.ok(d.reason && !/\n/.test(d.reason)); assert.ok(Object.values(CHECKS).includes(d.check)); }
  assert.deepEqual(run.kept.map((k) => k.url), ["u4"]);
  assert.equal(run.kept[0].source, "github-search", "every lead keeps its source");
  assert.ok(run.dropped.every((d) => d.source === "github-search"));
  assert.equal(run.modelStats.validFirstTry, 4);
  assert.ok("briefs" in run.timingsMs);
});

test("checkWorth drops a small bounty that many people already chase", () => {
  const r = checkWorth({ amount: 30, currency: "USD" }, { attempts: 57, claims: 0, openPrs: 14 }, null);
  assert.equal(r.ok, false);
  assert.match(r.reason, /^expected payout 0\.35 USD/);
  assert.equal(checkWorth({ amount: 250, currency: "USD" }, { attempts: 2, claims: 0, openPrs: 0 }, null).ok, true);
});
