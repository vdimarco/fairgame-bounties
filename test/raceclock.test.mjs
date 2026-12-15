import { test } from "node:test";
import assert from "node:assert/strict";
import { raceTimes, raceClock, spread, quantile, runRaceClock } from "../src/raceclock.mjs";
import { renderDashboard } from "../src/dashboard.mjs";

test("dashboard shows the race clock median and spread", () => {
  const s = (median) => ({ n: 10, min: 0.1, p10: 0.5, p25: 1, median, p75: 20, p90: 100, max: 900 });
  const race = { ranAt: "2026-12-15T05:00:00Z", issuesRead: 12, measured: 10, skipped: { noMergedLinkedPr: 2 }, prBeforeLabel: 1, closedFrom: "2026-01-01", closedTo: "2026-10-30", labelToFirstPrHours: s(4.1), labelToMergeHours: s(152.7) };
  const html = renderDashboard({ counts: {}, timingsMs: {} }, { race });
  assert.match(html, /Race clock/);
  assert.match(html, /first linked pull request opened<\/td><td class="n">10<\/td><td class="n"><b>4\.1<\/b>/);
  assert.match(html, /<b>152\.7<\/b>/);
});

const label = (at, name = "💎 Bounty") => ({ event: "labeled", created_at: at, label: { name } });
const xref = (url, opened, merged = null) => ({ event: "cross-referenced", created_at: opened, source: { issue: { html_url: url, created_at: opened, pull_request: { merged_at: merged } } } });

test("raceTimes takes the bounty label, the first linked PR and the first merge", () => {
  const t = raceTimes([
    label("2026-01-01T00:00:00Z", "bug"),
    label("2026-01-01T10:00:00Z"),
    xref("p2", "2026-01-01T15:00:00Z", "2026-01-03T10:00:00Z"),
    xref("p1", "2026-01-01T12:00:00Z"),
    { event: "cross-referenced", created_at: "2026-01-01T11:00:00Z", source: { issue: { html_url: "i9", created_at: "2026-01-01T11:00:00Z" } } },
  ]);
  assert.equal(t.labeledAt, Date.parse("2026-01-01T10:00:00Z"));
  assert.equal(t.firstPrAt, Date.parse("2026-01-01T12:00:00Z"));
  assert.equal(t.mergedAt, Date.parse("2026-01-03T10:00:00Z"));
  assert.equal(t.linkedPrs, 2);
  assert.deepEqual(raceTimes([]), { labeledAt: null, firstPrAt: null, mergedAt: null, linkedPrs: 0 });
});

test("quantile and spread", () => {
  assert.equal(quantile([1, 2, 3, 4], 0.5), 2.5);
  const s = spread([5, 1, 3, 2, 4]);
  assert.deepEqual([s.n, s.min, s.median, s.max, s.p25, s.p75], [5, 1, 3, 5, 2, 4]);
  assert.equal(spread([]).median, null);
});

test("raceClock leaves PRs opened before the label out of the label-to-PR spread and counts skips", () => {
  const H = 3_600_000;
  const rows = [
    { labeledAt: 0, firstPrAt: 2 * H, mergedAt: 10 * H },
    { labeledAt: 0, firstPrAt: 4 * H, mergedAt: 30 * H },
    { labeledAt: 5 * H, firstPrAt: 1 * H, mergedAt: 20 * H },
    { labeledAt: null, firstPrAt: 1, mergedAt: 2 },
    { labeledAt: 0, firstPrAt: 1, mergedAt: null },
  ];
  const c = raceClock(rows);
  assert.equal(c.measured, 3);
  assert.equal(c.prBeforeLabel, 1);
  assert.deepEqual(c.skipped, { noLabelEvent: 1, noMergedLinkedPr: 1 });
  assert.equal(c.labelToFirstPrHours.median, 3);
  assert.equal(c.labelToMergeHours.median, 15);
});

test("runRaceClock reads search results and every timeline page", async () => {
  const items = [{ html_url: "https://github.com/o/r/issues/1", number: 1, repository_url: "https://api.github.com/repos/o/r", closed_at: "2026-02-01T00:00:00Z" }];
  const page1 = [label("2026-01-01T00:00:00Z"), ...Array.from({ length: 99 }, () => ({ event: "commented" }))];
  const page2 = [xref("p", "2026-01-01T06:00:00Z", "2026-01-02T00:00:00Z")];
  const gh = { searchIssues: async () => ({ items }), timelinePage: async (r, n, page) => (page === 1 ? page1 : page === 2 ? page2 : []), calls: () => 3 };
  const run = await runRaceClock({ gh, limit: 10, log: () => {} });
  assert.equal(run.measured, 1);
  assert.equal(run.labelToFirstPrHours.median, 6);
  assert.equal(run.labelToMergeHours.median, 24);
});
