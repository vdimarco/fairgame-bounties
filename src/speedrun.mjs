// Speed run. Times the scout's model step on real issues from a saved sample, one call per issue,
// through the same model the scout uses (Nexus Auto on this plan). Each call records which model
// auto picked and how long it took, so the times are reported per model side by side.
// Usage: node --env-file-if-exists=.env src/speedrun.mjs [--issues 12] [--sample data/sample-2026-12-15.json]

import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { makeRanker, SYSTEM_PROMPT, issuePrompt, parseVerdict, VERDICT_TOKENS } from "./rank.mjs";
import { mapPool } from "./pool.mjs";
import { parseReward } from "./checks.mjs";
import { repoOfIssue } from "./github.mjs";
import { readSpend, addSpend } from "./spend.mjs";
import { quantile } from "./raceclock.mjs";

// Mean, median and p90 of a list of millisecond times.
export function summarize(msList) {
  const s = [...msList].sort((a, b) => a - b);
  if (!s.length) return null;
  const mean = Math.round(s.reduce((a, b) => a + b, 0) / s.length);
  const at = (q) => Math.round(quantile(s, q)); // same interpolated quantile as the race clock
  return { calls: s.length, meanMs: mean, medianMs: at(0.5), p90Ms: at(0.9), minMs: s[0], maxMs: s[s.length - 1] };
}

export function byModel(calls) {
  const groups = new Map();
  for (const c of calls) {
    const k = c.servedBy || "unknown";
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(c.ms);
  }
  return [...groups.entries()].map(([model, ms]) => ({ model, ...summarize(ms) })).sort((a, b) => a.meanMs - b.meanMs);
}

export function toLead(issue) {
  return {
    url: issue.url, repo: issue.repo || repoOfIssue(issue), number: issue.number, title: issue.title,
    labels: issue.labels || [], body: issue.body || "", repoFacts: "from the saved sample",
    crowd: { attempts: 0, claims: 0, openPrs: 0, mergedPrs: 0 }, comments: [],
    reward: parseReward(issue),
  };
}

export async function runSpeed({ ranker, issues, concurrency = 8 }) {
  const calls = [];
  const started = Date.now();
  await mapPool(issues, async (issue) => {
    const lead = toLead(issue);
    const s = Date.now();
    const r = await ranker.ask([{ role: "system", content: SYSTEM_PROMPT }, { role: "user", content: issuePrompt(lead) }], parseVerdict, VERDICT_TOKENS);
    calls.push({ url: lead.url, ms: Date.now() - s, servedBy: r.servedBy, ok: Boolean(r.ok), retried: Boolean(r.retried) });
  }, concurrency);
  return { model: ranker.model, calls, wallMs: Date.now() - started, valid: calls.filter((c) => c.ok).length };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const args = process.argv.slice(2);
  const opt = (n, f) => { const i = args.indexOf(n); return i >= 0 && args[i + 1] ? args[i + 1] : f; };
  const n = Number(opt("--issues", 12));
  const samplePath = opt("--sample", "data/sample-2026-12-15.json");
  const ranker = makeRanker();
  if (!ranker.ready) { console.log("FIREWORKS_API_KEY is not set."); process.exit(2); }
  const issues = JSON.parse(await readFile(samplePath, "utf8")).issues.slice(0, n);
  const before = (await readSpend()).totalUsd;
  const startCost = ranker.stats().costUsd;
  console.log(`Speed run: ${issues.length} model-step calls through model ${ranker.model}, eight at a time, on issues from ${samplePath}.`);
  const run = await runSpeed({ ranker, issues });
  const perModel = byModel(run.calls);
  const total = await addSpend(`speedrun ${ranker.model}`, ranker.stats().costUsd - startCost, ranker.stats().calls);
  const out = { ranAt: new Date().toISOString(), sample: samplePath, issues: issues.length, concurrency: 8, ...run, perModel, costUsd: Math.round((ranker.stats().costUsd - startCost) * 10000) / 10000 };
  await writeFile("out/speedrun.json", JSON.stringify(out, null, 2) + "\n");
  console.log(`All ${run.calls.length} calls together: ${(run.wallMs / 1000).toFixed(1)} s wall, ${run.valid} valid answers.`);
  console.log("Per model that auto picked:");
  for (const m of perModel) console.log(`  ${m.model.padEnd(40)} ${String(m.calls).padStart(3)} calls, mean ${(m.meanMs / 1000).toFixed(2)} s, median ${(m.medianMs / 1000).toFixed(2)} s, p90 ${(m.p90Ms / 1000).toFixed(2)} s`);
  console.log(`Cost ${out.costUsd} USD. Running model spend for this goal: ${total.toFixed(4)} USD of 10 USD.`);
  console.log("Wrote out/speedrun.json");
}
