import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runScout } from "../src/scout.mjs";
import { CHECKS } from "../src/checks.mjs";

const NOW = Date.parse("2026-12-15T00:00:00Z");
const yes = { payer_real: "yes", still_open: "yes", active_attempts: 0, open_prs: 0, agent_can_do: "yes", effort_hours: 2, reward: 100, currency: "USD", reason: "Real project, stated reward." };

async function run({ stars = 500, title = "Fix the deploy bug $100", verdict = yes, paidCount = 0, doneCount = 0 }) {
  const dir = await mkdtemp(join(tmpdir(), "fg-ft-"));
  const base = { state: "open", assignees: [], comments_count: 0, body: "", updated_at: "", created_at: "", labels: ["bounty"] };
  await writeFile(join(dir, "s.json"), JSON.stringify({ issues: [{ ...base, url: "u1", repo: "o/first", number: 1, title }] }));
  const repo = { full_name: "o/first", fork: false, archived: false, pushed_at: "2026-12-10T00:00:00Z", stargazers_count: stars, owner: { login: "o", type: "Organization" } };
  await writeFile(join(dir, "cache.json"), JSON.stringify({
    "o/first": { repo, paidCount, doneCount, openBounties: 1, lastPaidAt: null, checkedAt: NOW },
  }));
  const gh = { comments: async () => [], timeline: async () => [], calls: () => 0 };
  const ranker = { ready: true, rankAll: async (ls) => ls.map(() => ({ ok: true, verdict, servedBy: "m", ms: 1 })) };
  return runScout({ gh, ranker, sample: join(dir, "s.json"), cachePath: join(dir, "cache.json"), outDir: dir, briefTop: 0, nearMissPass: 0, log: () => {}, now: NOW });
}

test("a first-time payer with a real repo and a stated reward reaches the model and is kept on a yes", async () => {
  const r = await run({});
  assert.equal(r.kept.length, 1, "the first-time payer is kept when the model says payer_real yes");
  assert.equal(r.kept[0].firstTimePayer, true);
  assert.match(r.kept[0].repoFacts, /first-time payer candidate/);
});

test("a first-time candidate the model calls not a payer is dropped under real payer", async () => {
  const r = await run({ verdict: { ...yes, payer_real: "no", reason: "Bounty list reposting other repos." } });
  assert.equal(r.kept.length, 0);
  assert.equal(r.dropped[0].check, CHECKS.payer);
  assert.match(r.dropped[0].reason, /Bounty list/);
});

test("a small repo with no payment history is not a first-time candidate", async () => {
  const r = await run({ stars: 40 });
  assert.equal(r.kept.length, 0);
  assert.match(r.dropped[0].reason, /no past paid or completed bounties/);
  assert.equal(r.modelStats.calls, 0, "it never reaches the model");
});

test("a first-time issue with no stated reward is not a candidate", async () => {
  const r = await run({ title: "Fix the deploy bug" });
  assert.equal(r.kept.length, 0);
  assert.match(r.dropped[0].reason, /no past paid or completed bounties/);
});
