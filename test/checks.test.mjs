import { test } from "node:test";
import assert from "node:assert/strict";
import { parseReward, checkRepo, checkIssue, countCrowd, checkCrowd, winChance, worthPerHour, payerScore } from "../src/checks.mjs";
import { parseVerdict } from "../src/rank.mjs";
import { toGuildLead } from "../src/guild.mjs";

const NOW = Date.parse("2026-12-14T00:00:00Z");

test("parseReward reads labels, title and body", () => {
  assert.deepEqual(parseReward({ labels: [{ name: "$250" }], title: "x" }), { amount: 250, currency: "USD" });
  assert.deepEqual(parseReward({ title: "Fix login ($1,500 bounty)" }), { amount: 1500, currency: "USD" });
  assert.deepEqual(parseReward({ title: "x", body: "## 💎 $2k bounty" }), { amount: 2000, currency: "USD" });
  assert.deepEqual(parseReward({ title: "x", body: "Reward: 300 USDC" }), { amount: 300, currency: "USDC" });
  assert.equal(parseReward({ title: "no money here", body: "" }), null);
  assert.equal(parseReward({ title: "$10000000000000000000000000000000000000000 bounty" }), null);
});

test("checkRepo drops forks, archived, idle and unpaid repos with a reason", () => {
  const base = { fork: false, archived: false, pushed_at: "2026-12-01T00:00:00Z", owner: { login: "o", type: "Organization" } };
  assert.equal(checkRepo(null, 3, NOW).reason, "repo is gone or private");
  assert.equal(checkRepo({ ...base, archived: true }, 3, NOW).reason, "archived repo");
  assert.equal(checkRepo({ ...base, fork: true, parent: { full_name: "a/b" } }, 3, NOW).reason, "copy of a/b (fork)");
  assert.equal(checkRepo({ ...base, pushed_at: "2026-01-02T00:00:00Z" }, 3, NOW).reason, "no code pushed since 2026-01-02");
  assert.equal(checkRepo(base, 0, NOW).reason, "no past paid or completed bounties in the repo");
  assert.equal(checkRepo({ ...base, stargazers_count: 500 }, 0, NOW, 2, 3).ok, true); // completed bounty issues with linked PRs count as a payer
  assert.match(checkRepo({ ...base, stargazers_count: 500 }, 0, NOW, 23, 135).reason, /^bounty board: 135 open/);
  assert.match(checkRepo({ ...base, stargazers_count: 0 }, 0, NOW, 2, 1).reason, /under 100 stars/);
  assert.equal(checkRepo({ ...base, stargazers_count: 0 }, 3, NOW, 0, 40).ok, true); // 💰 Rewarded path is unchanged
  assert.equal(checkRepo(base, 4, NOW).ok, true);
});

test("checkIssue drops paid and assigned issues", () => {
  assert.equal(checkIssue({ state: "open", labels: ["💰 Rewarded"] }).ok, false);
  assert.equal(checkIssue({ state: "open", labels: [], assignees: [{ login: "ann" }] }).reason, "assigned to ann");
  assert.equal(checkIssue({ state: "open", labels: ["💎 Bounty"], assignees: [] }).ok, true);
});

test("countCrowd counts distinct people and linked pull requests, not bots", () => {
  const comments = [
    { user: { login: "a" }, body: "/attempt #12" },
    { user: { login: "a" }, body: "/attempt again" },
    { user: { login: "b" }, body: "I will try\n/attempt" },
    { user: { login: "c" }, body: "/claim #99" },
    { user: { login: "algora-pbc[bot]", type: "Bot" }, body: "/attempt" },
    { user: { login: "d" }, body: "see https://x/attempt-1" },
  ];
  const timeline = [
    { event: "cross-referenced", source: { issue: { html_url: "p1", state: "open", pull_request: {} } } },
    { event: "cross-referenced", source: { issue: { html_url: "p2", state: "closed", pull_request: { merged_at: null } } } },
    { event: "cross-referenced", source: { issue: { html_url: "i3", state: "open" } } },
  ];
  assert.deepEqual(countCrowd(comments, timeline), { attempts: 2, claims: 1, openPrs: 1, mergedPrs: 0, recent: { attempts: 2, claims: 1, openPrs: 1 } });
  assert.equal(checkCrowd({ mergedPrs: 1 }).ok, false);
});

test("countCrowd keeps attempts and pull requests inside the freshness window only", () => {
  const now = Date.parse("2026-12-15T00:00:00Z");
  const comments = [
    { user: { login: "old" }, body: "/attempt", created_at: "2024-03-01T00:00:00Z" },
    { user: { login: "fresh" }, body: "/attempt #1", created_at: "2026-12-10T00:00:00Z" },
    { user: { login: "nodate" }, body: "/claim" },
  ];
  const timeline = [
    { event: "cross-referenced", source: { issue: { html_url: "p1", state: "open", pull_request: { merged_at: null }, created_at: "2025-01-01T00:00:00Z" } } },
    { event: "cross-referenced", source: { issue: { html_url: "p2", state: "open", pull_request: { merged_at: null }, created_at: "2026-12-01T00:00:00Z" } } },
  ];
  const crowd = countCrowd(comments, timeline, { now });
  assert.equal(crowd.attempts, 2, "totals keep every person");
  assert.equal(crowd.openPrs, 2);
  assert.deepEqual(crowd.recent, { attempts: 1, claims: 1, openPrs: 1 }, "the 2024 attempt and the 2025 PR fall out; the undated claim stays in");
  assert.ok(winChance(crowd) > winChance({ ...crowd, recent: { attempts: 2, claims: 1, openPrs: 2 } }), "a stale rival does not lower the chance");
  assert.equal(winChance({ attempts: 3, claims: 0, openPrs: 0 }), 0.25, "no recent counts falls back to the totals");
});

test("worth per hour falls as more people try", () => {
  const empty = { attempts: 0, claims: 0, openPrs: 0 };
  const busy = { attempts: 3, claims: 0, openPrs: 1 };
  assert.equal(winChance(empty), 1);
  assert.equal(worthPerHour({ amount: 100, currency: "USD" }, empty, 4), 25);
  assert.ok(worthPerHour({ amount: 100, currency: "USD" }, busy, 4) < 25);
  assert.equal(worthPerHour({ amount: 100, currency: "JNZ" }, empty, 4), null);
  assert.equal(payerScore(0), 1);
  assert.equal(payerScore(2), 2);
  assert.equal(payerScore(9), 3);
});

test("parseVerdict accepts fenced JSON and rejects bad fields", () => {
  const good = '```json\n{"payer_real":"Yes","still_open":"unsure","active_attempts":2,"open_prs":1,"agent_can_do":"yes","effort_hours":3,"reward":200,"currency":"usd","reason":"Small parser fix with tests."}\n```';
  const r = parseVerdict(good);
  assert.equal(r.ok, true);
  assert.equal(r.verdict.payer_real, "yes");
  assert.equal(r.verdict.currency, "USD");
  assert.equal(parseVerdict('{"payer_real":"maybe"}').ok, false);
  assert.equal(parseVerdict("no json here").ok, false);
});

test("toGuildLead passes the Guild gate shape", () => {
  const lead = {
    url: "https://github.com/o/r/issues/1", title: "Fix it", repo: "o/r", paidCount: 3,
    labels: ["💎 Bounty"], reward: { amount: 150, currency: "USD" },
    crowd: { attempts: 1, openPrs: 0 }, verdict: { reason: "Clear scope." },
  };
  const g = toGuildLead(lead);
  assert.equal(g.kind, "code_bounty");
  assert.equal(g.platform, "algora");
  assert.equal(g.payerScore, 2);
  assert.match(g.reward, /^150 USD/);
});

test("checkRepo drops a repo whose payment evidence is older than 18 months", () => {
  const now = Date.parse("2026-12-15T00:00:00Z");
  const repo = { fork: false, archived: false, pushed_at: "2026-12-10T00:00:00Z", stargazers_count: 500, owner: { login: "o", type: "Organization" } };
  assert.equal(checkRepo(repo, 3, now, 0, 0, "2026-12-01T00:00:00Z").ok, true, "recent payment passes");
  const stale = checkRepo(repo, 3, now, 0, 0, "2023-12-20T00:00:00Z");
  assert.equal(stale.ok, false);
  assert.match(stale.reason, /last paid bounty 2023-12-20, over 18 months ago/);
  assert.equal(checkRepo(repo, 3, now, 0, 0, null).ok, true, "no date recorded keeps the old behaviour");
});
