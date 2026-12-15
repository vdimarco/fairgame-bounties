import { test } from "node:test";
import assert from "node:assert/strict";
import { renderDashboard } from "../src/dashboard.mjs";

const run = {
  ranAt: "2026-12-15T00:00:00Z",
  timingsMs: { collect: 100, repoChecks: 2000, crowding: 1500, model: 9000, briefs: 800 },
  githubCalls: 42, model: "3 calls",
  counts: { collected: 3, kept: 1, dropped: 2, sources: { "github-search": 2, "repo-poll": 1 } },
  checkCounts: { "real payer": 1, "still open": 0, "agent can do it": 0, "worth it": 1 },
  dropCounts: { "real payer: archived repo": 1, "worth it: no reward": 1 },
  briefs: ["out/briefs/o__r__7.md"],
  kept: [{ url: "https://github.com/o/r/issues/7", repo: "o/r", number: 7, title: "Fix <script>x</script>", reward: { amount: 250, currency: "USD" }, crowd: { attempts: 1, openPrs: 0 }, winChance: 0.5, worthPerHour: 31.25, verdict: { effort_hours: 4, reason: "Clear scope." } }],
  dropped: [{ url: "u1", title: "A", check: "real payer", reason: "archived repo" }, { url: "u2", title: "B", check: "worth it", reason: "no reward stated" }],
};

test("dashboard ranks kept leads, links briefs, shows drops and stage times", () => {
  const html = renderDashboard(run);
  assert.match(html, /href="briefs\/o__r__7\.md"/);
  assert.match(html, /31\.25/);
  assert.match(html, /real payer: 1 dropped/);
  assert.match(html, /archived repo/);
  assert.match(html, /Model step<\/td><td class="n">9\.0 s/);
  assert.match(html, /13\.4 s/); // total of all stages
  assert.ok(!html.includes("<script>"), "issue text is escaped");
  assert.ok(!/<script|https?:\/\/(?!github\.com)[^"]*\.(js|css)/.test(html), "no scripts or outside assets");
  assert.ok(!html.includes("Guild dry run"), "no Guild section without a dry run file");
});

test("dashboard shows the Guild dry run with each outcome and reason", () => {
  const guild = { ranAt: "2026-12-15T04:00:00Z", guildSourceCommit: "6af982ef2c", counts: { accepted: 0, refused: 1 }, rows: [{ url: "https://github.com/o/r/issues/7", title: "Fix it", accepted: false, reason: "payer score below 2", payerScore: 1, escrow: "" }] };
  const html = renderDashboard(run, { guild });
  assert.match(html, /Guild dry run/);
  assert.match(html, /refuse<\/td>.*payer score below 2/);
  assert.match(html, /6af982e/);
});

test("dashboard names the two collection lanes", () => {
  const html = renderDashboard(run);
  assert.match(html, /Collected by lane: 2 github-search, 1 repo-poll/);
});
