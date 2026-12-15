#!/usr/bin/env node
// Usage:
//   node src/cli.mjs [--limit 200] [--save-sample data/sample.json] [--sample data/sample.json] [--full-discovery] [--no-model]
// Needs GITHUB_TOKEN for GitHub. Needs FIREWORKS_API_KEY for the model step.

import { makeGithub } from "./github.mjs";
import { makeRanker } from "./rank.mjs";
import { runScout } from "./scout.mjs";
import { writeDashboard } from "./dashboard.mjs";
import { readSpend, addSpend, STOP_AT_USD } from "./spend.mjs";

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : fallback;
};

const gh = makeGithub({ log: (m) => console.log("  " + m) });
if (!process.env.GITHUB_TOKEN && !process.env.GH_TOKEN) {
  console.log("GITHUB_TOKEN is not set, so GitHub sees these calls as anonymous: 60 requests an hour, shared by this IP. Set it, or a live run will stop in the repo-check or monitoring stage.");
}
const ranker = args.includes("--no-model") ? null : makeRanker();
if (!args.includes("--no-model") && !ranker.ready) console.log("FIREWORKS_API_KEY is not set, so the model step is skipped.");

const spentBefore = (await readSpend()).totalUsd;
if (ranker?.ready && spentBefore >= STOP_AT_USD) { console.log(`Model spend for this goal is ${spentBefore} USD, at the stop line of ${STOP_AT_USD} USD. Stopping to ask.`); process.exit(2); }
const started = Date.now();
const run = await runScout({
  gh,
  ranker,
  sample: opt("--sample"),
  saveSample: opt("--save-sample"),
  limit: Number(opt("--limit", 200)),
  fullDiscovery: args.includes("--full-discovery"),
});
const total = Date.now() - started;

const secs = (ms) => (ms / 1000).toFixed(1) + "s";
console.log("");
console.log(`Kept ${run.counts.kept} of ${run.counts.collected} in ${secs(total)}.`);
console.log("Time per stage:");
const stages = [["collect", "collect"], ["repoChecks", "repo checks"], ["crowding", "crowding"], ["model", "model step"], ["nearMiss", "near misses"], ["briefs", "briefs"]];
for (const [k, name] of stages) console.log(`  ${name.padEnd(12)} ${secs(run.timingsMs[k] || 0).padStart(7)}`);
console.log(`  ${"total".padEnd(12)} ${secs(total).padStart(7)}`);
console.log(`Model step: ${run.model}.`);
if (run.modelUse?.calls) {
  console.log(`Model use, verdicts, near-miss pass and briefs: ${run.modelUse.calls} calls, ${run.modelUse.costUsd} USD as reported by Fireworks.`);
  const total = await addSpend(`scout ${ranker.model}`, run.modelUse.costUsd, run.modelUse.calls);
  console.log(`Running model spend for this goal: ${total.toFixed(4)} USD of 10 USD.`);
}
if (run.crowdUnread) console.log(`Comments and pull request links could not be read for ${run.crowdUnread} issues, so crowding is not counted for them.`);
console.log("");
console.log("Dropped, by check:");
for (const [check, n] of Object.entries(run.checkCounts)) console.log(`  ${String(n).padStart(4)}  ${check}`);
console.log("");
console.log("Dropped, by reason:");
for (const [reason, n] of Object.entries(run.dropCounts).sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(4)}  ${reason}`);
console.log("");
console.log("Kept, best first:");
for (const l of run.kept.slice(0, 15)) {
  const reward = l.reward ? `${l.reward.amount} ${l.reward.currency}` : "no reward stated";
  const worth = l.worthPerHour != null ? `, ${l.worthPerHour} USD/h` : "";
  const crowd = l.crowdKnown === false ? "crowd not read" : `${l.crowd.attempts} trying, ${l.crowd.openPrs} open PRs`;
  console.log(`  ${reward.padEnd(16)} ${crowd.padEnd(26)}${worth}  ${l.url}`);
  if (l.verdict?.reason) console.log(`                 ${l.verdict.reason}`);
}
console.log("");
console.log(`Near misses, failed exactly one check: ${run.nearMisses?.count ?? 0}. Best 10:`);
for (const n of run.nearMisses?.top || []) {
  const reward = n.reward ? `${n.reward.amount} ${n.reward.currency}` : "no reward";
  console.log(`  ${reward.padEnd(16)} ${n.check.padEnd(16)} ${n.url}`);
  console.log(`                 ${n.reason}`);
}
console.log("");
await writeDashboard("out/latest.json", "out/index.html");
console.log("Wrote out/latest.json, out/index.html (dashboard), out/briefs/ and out/guild-leads.json (Guild payload, dryRun true, not sent).");
