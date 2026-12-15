// Race clock. For closed 💎 Bounty issues that have a merged pull request, measures from the
// timeline how long after the bounty label the first linked pull request was opened, and how long
// until the first linked pull request was merged. Real GitHub timelines only; nothing is posted.
// Usage: node src/raceclock.mjs [--limit 300] [out/race-clock.json]

import { writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { makeGithub, repoOfIssue } from "./github.mjs";
import { mapPool } from "./pool.mjs";
import { BOUNTY_LABEL } from "./checks.mjs";

const HOUR = 3_600_000;
// GitHub's linked:pr filter misses many issues, so the search takes every completed bounty issue
// and the timeline decides whether a linked pull request was merged.
export const RACE_QUERY = `label:"${BOUNTY_LABEL}" is:issue is:closed reason:completed`;

// From one issue's timeline: when the bounty label went on, when the first linked pull request was
// opened, and when the first linked pull request was merged. Missing parts stay null.
export function raceTimes(timeline = []) {
  let labeledAt = null;
  const prs = new Map();
  for (const e of timeline || []) {
    if (e?.event === "labeled" && e.label?.name === BOUNTY_LABEL) {
      const t = Date.parse(e.created_at);
      if (Number.isFinite(t) && (labeledAt == null || t < labeledAt)) labeledAt = t;
    }
    if (e?.event === "cross-referenced" && e.source?.issue?.pull_request) {
      const pr = e.source.issue;
      prs.set(pr.html_url, { url: pr.html_url, openedAt: Date.parse(pr.created_at), mergedAt: pr.pull_request.merged_at ? Date.parse(pr.pull_request.merged_at) : null });
    }
  }
  const list = [...prs.values()].filter((p) => Number.isFinite(p.openedAt));
  const firstPr = list.length ? Math.min(...list.map((p) => p.openedAt)) : null;
  const merged = list.map((p) => p.mergedAt).filter(Number.isFinite);
  const firstMerge = merged.length ? Math.min(...merged) : null;
  return { labeledAt, firstPrAt: firstPr, mergedAt: firstMerge, linkedPrs: list.length };
}

export function quantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (pos - lo);
}

// Median and spread in hours, rounded to 0.1 h.
export function spread(hours) {
  const s = hours.filter(Number.isFinite).sort((a, b) => a - b);
  const r = (x) => (x == null ? null : Math.round(x * 10) / 10);
  return { n: s.length, min: r(s[0] ?? null), p10: r(quantile(s, 0.1)), p25: r(quantile(s, 0.25)), median: r(quantile(s, 0.5)), p75: r(quantile(s, 0.75)), p90: r(quantile(s, 0.9)), max: r(s[s.length - 1] ?? null) };
}

// Turns per-issue times into the two clocks. A pull request opened before the label is a head start,
// not a race: it is counted on its own and left out of the label-to-PR spread.
export function raceClock(rows) {
  const measured = rows.filter((r) => r.labeledAt != null && r.mergedAt != null);
  const toPr = [];
  let prBeforeLabel = 0;
  for (const r of measured) {
    if (r.firstPrAt == null) continue;
    const h = (r.firstPrAt - r.labeledAt) / HOUR;
    if (h < 0) prBeforeLabel += 1; else toPr.push(h);
  }
  const toMerge = measured.map((r) => (r.mergedAt - r.labeledAt) / HOUR).filter((h) => h >= 0);
  return {
    issuesRead: rows.length,
    measured: measured.length,
    skipped: { noLabelEvent: rows.filter((r) => r.labeledAt == null).length, noMergedLinkedPr: rows.filter((r) => r.labeledAt != null && r.mergedAt == null).length },
    prBeforeLabel,
    mergedBeforeLabel: measured.length - toMerge.length,
    labelToFirstPrHours: spread(toPr),
    labelToMergeHours: spread(toMerge),
  };
}

export async function runRaceClock({ gh, limit = 300, concurrency = 8, now = Date.now(), log = console.log }) {
  const started = Date.now();
  // Search pages can come back short when GitHub marks them incomplete, so keep paging until a page
  // is empty or the total is reached. Search returns at most 1,000 results (10 pages).
  const seen = new Map();
  for (let page = 1; seen.size < limit && page <= 10; page += 1) {
    const res = await gh.searchIssues(RACE_QUERY, page, 100);
    const items = res?.items || [];
    for (const it of items) if (!seen.has(it.html_url)) seen.set(it.html_url, it);
    if (!items.length || seen.size >= (res?.total_count || 0)) break;
  }
  const issues = [...seen.values()];
  const picked = issues.slice(0, limit);
  log(`Race clock: reading the timelines of ${picked.length} closed ${BOUNTY_LABEL} issues.`);
  const rows = await mapPool(picked, async (i) => {
    const repo = repoOfIssue(i);
    const timeline = [];
    for (let page = 1; page <= 5; page += 1) {
      const events = await gh.timelinePage(repo, i.number, page);
      if (!Array.isArray(events)) break;
      timeline.push(...events);
      if (events.length < 100) break;
    }
    const t = raceTimes(timeline);
    const iso = (ms) => (ms == null ? null : new Date(ms).toISOString());
    return { url: i.html_url, repo, closedAt: i.closed_at, ...t, labeledAtIso: iso(t.labeledAt), firstPrAtIso: iso(t.firstPrAt), mergedAtIso: iso(t.mergedAt) };
  }, concurrency);
  const ok = rows.filter((r) => r && r.url);
  const clock = raceClock(ok);
  return {
    ranAt: new Date(now).toISOString(),
    query: RACE_QUERY,
    sort: "most recently updated first",
    tookMs: Date.now() - started,
    githubCalls: gh.calls(),
    ...clock,
    closedFrom: ok.map((r) => r.closedAt).filter(Boolean).sort()[0] || null,
    closedTo: ok.map((r) => r.closedAt).filter(Boolean).sort().slice(-1)[0] || null,
    issues: ok.map(({ labeledAt, firstPrAt, mergedAt, ...rest }) => rest),
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const args = process.argv.slice(2);
  const i = args.indexOf("--limit");
  const limit = i >= 0 ? Number(args[i + 1]) : 300;
  const outPath = args.find((a, k) => !a.startsWith("--") && args[k - 1] !== "--limit") || "out/race-clock.json";
  const gh = makeGithub({ log: (m) => console.log("  " + m) });
  const run = await runRaceClock({ gh, limit });
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, JSON.stringify(run, null, 2) + "\n");
  const f = (s) => `median ${s.median} h, p25 ${s.p25} h, p75 ${s.p75} h, p10 ${s.p10} h, p90 ${s.p90} h, n ${s.n}`;
  console.log(`Read ${run.issuesRead} issues, measured ${run.measured} (closed ${String(run.closedFrom).slice(0, 10)} to ${String(run.closedTo).slice(0, 10)}).`);
  console.log(`Skipped: ${run.skipped.noLabelEvent} with no ${BOUNTY_LABEL} label event, ${run.skipped.noMergedLinkedPr} with no merged linked PR in the timeline.`);
  console.log(`Label to first linked PR: ${f(run.labelToFirstPrHours)}. ${run.prBeforeLabel} had a PR before the label.`);
  console.log(`Label to merge: ${f(run.labelToMergeHours)}.`);
  console.log(`${run.githubCalls} GitHub calls in ${(run.tookMs / 1000).toFixed(1)} s. Wrote ${outPath}`);
}
