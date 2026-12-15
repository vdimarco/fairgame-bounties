import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { failedChecks, nearMisses, secondPassCandidates } from "../src/nearmiss.mjs";
import { CHECKS } from "../src/checks.mjs";
import { runScout } from "../src/scout.mjs";
import { renderDashboard } from "../src/dashboard.mjs";

const yes = { payer_real: "yes", still_open: "yes", agent_can_do: "yes", effort_hours: 4, reward: 0, currency: "", reason: "fine" };
const crowd0 = { attempts: 0, claims: 0, openPrs: 0, mergedPrs: 0 };
const lead = (over) => ({ url: "u", repo: "o/r", number: 1, title: "t", dropped: "x", crowdKnown: true, crowd: crowd0, verdict: yes, reward: { amount: 200, currency: "USD" }, ...over });

test("failedChecks lists every failed check and is unknown without crowding or a verdict", () => {
  assert.deepEqual(failedChecks(lead({})).fails, []);
  const two = failedChecks(lead({ repoFail: "archived repo", verdict: { ...yes, agent_can_do: "no", reason: "needs a phone" } }));
  assert.deepEqual(two.fails.map((f) => f.check), [CHECKS.payer, CHECKS.agent]);
  assert.equal(failedChecks(lead({ verdict: null })).known, false);
  assert.equal(failedChecks(lead({ crowdKnown: undefined })).known, false);
});

test("a crowded bounty fails worth on crowding; a merged pull request fails still open on crowding", () => {
  const crowded = failedChecks(lead({ reward: { amount: 20, currency: "USD" }, crowd: { ...crowd0, attempts: 9, openPrs: 3 } }));
  assert.equal(crowded.fails.length, 1);
  assert.equal(crowded.fails[0].check, CHECKS.worth);
  assert.equal(crowded.fails[0].cause, "crowding");
  const merged = failedChecks(lead({ crowd: { ...crowd0, mergedPrs: 1 } }));
  assert.deepEqual(merged.fails.map((f) => [f.check, f.cause]), [[CHECKS.open, "crowding"]]);
});

test("nearMisses keeps only one-check failures, best USD per hour first, at most top", () => {
  const leads = [
    lead({ url: "a", repoFail: "no past paid or completed bounties in the repo", reward: { amount: 100, currency: "USD" } }),
    lead({ url: "b", repoFail: "archived repo", issueFail: "assigned to x" }),
    lead({ url: "c", issueFail: "assigned to ann", reward: { amount: 800, currency: "USD" } }),
    lead({ url: "d", repoFail: "archived repo", reward: { amount: 50, currency: "XTR" } }),
    lead({ url: "e", repoFail: "archived repo", verdict: null }),
  ];
  const nm = nearMisses(leads, 2);
  assert.equal(nm.count, 3);
  assert.deepEqual(nm.top.map((n) => n.url), ["c", "a"]);
  assert.equal(nm.top[0].check, CHECKS.open);
  assert.equal(nm.top[0].reason, "assigned to ann");
});

test("secondPassCandidates picks unfinished leads with at most one known failure, priced first", () => {
  const leads = [
    lead({ url: "a", repoFail: "archived repo", crowdKnown: undefined, verdict: null, reward: { amount: 50, currency: "USD" } }),
    lead({ url: "b", repoFail: "archived repo", issueFail: "assigned", crowdKnown: undefined, verdict: null }),
    lead({ url: "c", repoFail: "archived repo", crowdKnown: undefined, verdict: null, reward: { amount: 900, currency: "USD" } }),
    lead({ url: "d", repoFail: "repo is gone or private", repoFound: false, crowdKnown: undefined, verdict: null }),
    lead({ url: "e", repoFail: "archived repo" }),
  ];
  assert.deepEqual(secondPassCandidates(leads, 5).map((l) => l.url), ["c", "a"]);
});

test("runScout reports near misses after a second pass and keeps the kept list unchanged", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fg-nm-"));
  const NOW = Date.parse("2026-12-14T00:00:00Z");
  const base = { state: "open", assignees: [], comments_count: 0, body: "", updated_at: "", created_at: "", labels: ["💎 Bounty"] };
  const issues = [
    { ...base, url: "u1", repo: "o/new", number: 1, title: "a $300" },
    { ...base, url: "u2", repo: "o/live", number: 2, title: "b $400" },
    { ...base, url: "u3", repo: "o/live", number: 3, title: "c $50", assignees: [{ login: "ann" }] },
  ];
  await writeFile(join(dir, "s.json"), JSON.stringify({ issues }));
  const live = { full_name: "o/live", fork: false, archived: false, pushed_at: "2026-12-01T00:00:00Z", stargazers_count: 500, owner: { login: "o", type: "Organization" } };
  await writeFile(join(dir, "cache.json"), JSON.stringify({
    "o/new": { repo: { ...live, full_name: "o/new", stargazers_count: 40 }, paidCount: 0, doneCount: 0, openBounties: 0, lastPaidAt: "2026-12-01T00:00:00Z", checkedAt: NOW },
    "o/live": { repo: live, paidCount: 3, doneCount: 0, openBounties: 0, lastPaidAt: "2026-12-01T00:00:00Z", checkedAt: NOW },
  }));
  const reads = [];
  const gh = { comments: async (r, n) => { reads.push(n); return []; }, timeline: async () => [], calls: () => 0 };
  const ranker = { ready: true, rankAll: async (ls) => ls.map(() => ({ ok: true, verdict: { ...yes, effort_hours: 2 }, servedBy: "m", ms: 1 })) };
  const run = await runScout({ gh, ranker, sample: join(dir, "s.json"), cachePath: join(dir, "cache.json"), outDir: dir, briefTop: 0, log: () => {}, now: NOW });
  assert.deepEqual(run.kept.map((k) => k.url), ["u2"]);
  assert.equal(run.nearMisses.count, 2);
  assert.deepEqual(run.nearMisses.top.map((n) => [n.url, n.check]), [["u1", CHECKS.payer], ["u3", CHECKS.open]]);
  assert.deepEqual(run.nearMisses.secondPass, { crowdReads: 2, modelCalls: 2 });
  assert.ok("nearMiss" in run.timingsMs);
  const html = renderDashboard(run);
  assert.match(html, /Near misses: failed exactly one check/);
  assert.match(html, /no past paid or completed bounties/);
});
