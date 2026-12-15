// One static HTML page from out/latest.json: leads ranked, why the rest were dropped,
// time per stage, and a link to each brief. No scripts, no outside requests.
// Usage: node src/dashboard.mjs [out/latest.json] [out/index.html]

import { readFile, writeFile } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";

const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const secs = (ms) => ((ms || 0) / 1000).toFixed(1) + " s";
const STAGES = [["collect", "Collect"], ["repoChecks", "Repo checks"], ["crowding", "Crowding"], ["model", "Model step"], ["nearMiss", "Near-miss pass"], ["briefs", "Briefs"]];

// Extra sections, each read from its own file next to latest.json when it exists.
function guildSection(g) {
  if (!g) return "";
  const rows = (g.rows || []).map((r) => `<tr><td>${r.accepted ? "accept" : "refuse"}</td><td><a href="${esc(r.url)}">${esc(r.title)}</a></td><td>${esc(r.reason)}</td><td class="n">${esc(r.payerScore)}</td><td>${esc(r.escrow || "none")}</td></tr>`).join("\n");
  return `<h2>Guild dry run, on this computer</h2>
<p class="t">out/guild-leads.json fed to the vendored Clanksmith Guild import code (commit ${esc(String(g.guildSourceCommit || "").slice(0, 7))}) with an empty job store. Nothing was sent. ${g.counts?.accepted ?? 0} accepted, ${g.counts?.refused ?? 0} refused. Run at ${esc(g.ranAt)}.</p>
<table><thead><tr><th>Guild</th><th>Lead</th><th>Reason</th><th class="n">Payer score</th><th>Escrow</th></tr></thead><tbody>${rows || `<tr><td colspan="5">No leads in the payload.</td></tr>`}</tbody></table>`;
}

function raceSection(rc) {
  if (!rc) return "";
  const row = (name, s) => `<tr><td>${name}</td><td class="n">${s.n}</td><td class="n"><b>${s.median ?? "–"}</b></td><td class="n">${s.p10 ?? "–"}</td><td class="n">${s.p25 ?? "–"}</td><td class="n">${s.p75 ?? "–"}</td><td class="n">${s.p90 ?? "–"}</td></tr>`;
  return `<h2>Race clock: how fast bounties get taken</h2>
<p class="t">From the timelines of ${rc.issuesRead} closed ${esc("💎 Bounty")} issues (most recently updated first, closed ${esc(String(rc.closedFrom || "").slice(0, 10))} to ${esc(String(rc.closedTo || "").slice(0, 10))}). ${rc.measured} had a bounty label event and a merged linked pull request; ${rc.skipped?.noMergedLinkedPr ?? 0} had no merged linked pull request in the timeline and are left out. ${rc.prBeforeLabel} had a pull request opened before the label, so they are left out of the first row. Hours, measured from the bounty label. Run at ${esc(rc.ranAt)}.</p>
<table><thead><tr><th>From the bounty label to</th><th class="n">Issues</th><th class="n">Median</th><th class="n">p10</th><th class="n">p25</th><th class="n">p75</th><th class="n">p90</th></tr></thead>
<tbody>${row("first linked pull request opened", rc.labelToFirstPrHours)}
${row("first linked pull request merged", rc.labelToMergeHours)}</tbody></table>`;
}

function nearMissSection(nm) {
  if (!nm) return "";
  const rows = (nm.top || []).map((n, i) => {
    const reward = n.reward ? `${n.reward.amount} ${n.reward.currency}` : "not stated";
    return `<tr><td class="n">${i + 1}</td><td><a href="${esc(n.url)}">${esc(n.repo)}#${esc(n.number)}</a><div class="t">${esc(n.title)}</div></td><td class="n">${esc(reward)}</td><td>${esc(n.check)}</td><td>${esc(n.reason)}</td><td class="n">${n.worthPerHour ?? "–"}</td></tr>`;
  }).join("\n");
  return `<h2>Near misses: failed exactly one check</h2>
<p class="t">${nm.count} dropped leads failed exactly one of the four checks, with all four checked. Leads dropped early got a second pass (${nm.secondPass?.crowdReads ?? 0} crowd reads, ${nm.secondPass?.modelCalls ?? 0} model calls) before they could count. The best 10:</p>
<table><thead><tr><th class="n">#</th><th>Issue</th><th class="n">Reward</th><th>Failed check</th><th>Reason</th><th class="n">USD/h</th></tr></thead><tbody>${rows || `<tr><td colspan="6">No lead failed exactly one check.</td></tr>`}</tbody></table>`;
}

function attemptsSection(index) {
  if (!index || !index.length) return "";
  const rows = index.map((a) => {
    const short = String(a.lead || "").replace("https://github.com/", "");
    const models = (a.servedBy || []).join(", ") || "–";
    return `<tr><td><a href="${esc(a.lead)}">${esc(short)}</a><div class="t">${esc(a.from)}</div></td><td>${esc(a.status)}</td><td class="n">${a.baselineExit ?? "–"}</td><td class="n">${(a.totalMs / 1000).toFixed(0)} s</td><td>${esc(models)}</td><td class="n">${a.costUsd ?? 0}</td></tr>`;
  }).join("\n");
  const green = index.filter((a) => a.status === "tests pass").length;
  return `<h2>Solver attempts, in Docker</h2>
<p class="t">Each lead cloned, dependencies installed with network, then every test run with network off, capabilities dropped, and no key or token in the container. 20 minutes per attempt. ${green} of ${index.length} ended with the model's tests passing. Diffs, test output and timings are in out/attempts/.</p>
<table><thead><tr><th>Lead</th><th>Outcome</th><th class="n">Baseline exit</th><th class="n">Time</th><th>Model auto picked</th><th class="n">USD</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function speedSection(sp) {
  if (!sp) return "";
  const by = {};
  for (const c of sp.calls || []) {
    const k = c.servedBy || "unknown";
    (by[k] ||= []).push(c.ms);
  }
  const rows = Object.entries(by).map(([k, list]) => {
    list.sort((a, b) => a - b);
    const mean = list.reduce((s, n) => s + n, 0) / list.length;
    const median = list[Math.floor(list.length / 2)];
    return `<tr><td>${esc(k)}</td><td class="n">${list.length}</td><td class="n">${(mean / 1000).toFixed(2)} s</td><td class="n">${(median / 1000).toFixed(2)} s</td><td class="n">${(list[list.length - 1] / 1000).toFixed(2)} s</td></tr>`;
  }).join("\n");
  return `<h2>Speed run: what the plan's model auto actually picked</h2>
<p class="t">${sp.issues} scout model calls, ${sp.concurrency} at a time, on ${esc(sp.sample)}. The plan offers only model auto, so this is the time for each model auto picked, not a side-by-side of two chosen models. Run at ${esc(sp.ranAt)}.</p>
<table><thead><tr><th>Model auto picked</th><th class="n">Calls</th><th class="n">Mean</th><th class="n">Median</th><th class="n">Slowest</th></tr></thead><tbody>${rows}</tbody></table>`;
}

export function renderDashboard(run, extra = {}) {
  const briefFor = new Map((run.briefs || []).map((p) => [basename(p, ".md"), "briefs/" + basename(p)]));
  const slug = (l) => `${String(l.repo || "").replace("/", "__")}__${l.number}`;
  const total = STAGES.reduce((n, [k]) => n + (run.timingsMs?.[k] || 0), 0);
  const maxStage = Math.max(1, ...STAGES.map(([k]) => run.timingsMs?.[k] || 0));

  const keptRows = (run.kept || []).map((l, i) => {
    const reward = l.reward ? `${l.reward.amount} ${l.reward.currency}` : "not stated";
    const crowd = l.crowdKnown === false ? "not read" : `${l.crowd.attempts} trying, ${l.crowd.openPrs} open PRs`;
    const brief = briefFor.get(slug(l));
    return `<tr><td class="n">${i + 1}</td><td><a href="${esc(l.url)}">${esc(l.repo)}#${esc(l.number)}</a><div class="t">${esc(l.title)}</div>${l.verdict?.reason ? `<div class="why">${esc(l.verdict.reason)}</div>` : ""}</td><td class="n">${esc(reward)}</td><td>${esc(crowd)}</td><td class="n">${Math.round((l.winChance ?? 0) * 100)}%</td><td class="n">${l.verdict?.effort_hours ?? "–"}</td><td class="n">${l.worthPerHour ?? "–"}</td><td>${brief ? `<a href="${esc(brief)}">brief</a>` : "–"}</td></tr>`;
  }).join("\n");

  const checkRows = Object.entries(run.checkCounts || {}).map(([c, n]) => `<tr><td>${esc(c)}</td><td class="n">${n}</td></tr>`).join("\n");
  const reasonRows = Object.entries(run.dropCounts || {}).sort((a, b) => b[1] - a[1]).map(([r, n]) => `<tr><td>${esc(r)}</td><td class="n">${n}</td></tr>`).join("\n");
  const stageRows = STAGES.map(([k, name]) => {
    const ms = run.timingsMs?.[k] || 0;
    return `<tr><td>${name}</td><td class="n">${secs(ms)}</td><td class="bar"><span style="width:${Math.round((ms / maxStage) * 100)}%"></span></td></tr>`;
  }).join("\n");

  const byCheck = {};
  for (const d of run.dropped || []) (byCheck[d.check || "other"] ||= []).push(d);
  const dropLists = Object.entries(byCheck).map(([check, ds]) => `<details><summary>${esc(check)}: ${ds.length} dropped</summary><ul>${ds.map((d) => `<li><a href="${esc(d.url)}">${esc(d.title)}</a> — ${esc(d.reason)}</li>`).join("")}</ul></details>`).join("\n");

  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Fair Game: bounty leads</title>
<style>
:root{--ink:#1d1d1f;--mute:#6b6b70;--line:#e3e3e6;--accent:#1f6f50;--bg:#fbfbf9}
@media (prefers-color-scheme:dark){:root{--ink:#ececec;--mute:#9a9aa0;--line:#33343a;--accent:#5fc79a;--bg:#16171a}}
body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:1060px;margin:0 auto;padding:32px 20px 60px}
h1{font-size:26px;margin:0 0 4px}h2{font-size:17px;margin:34px 0 10px}
.sub{color:var(--mute);margin:0 0 22px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}
.tile{border:1px solid var(--line);border-radius:8px;padding:12px 14px}.tile b{display:block;font-size:24px}.tile span{color:var(--mute);font-size:13px}
table{border-collapse:collapse;width:100%}th,td{text-align:left;padding:7px 8px;border-bottom:1px solid var(--line);vertical-align:top}
th{font-size:12px;color:var(--mute);font-weight:600;text-transform:uppercase;letter-spacing:.03em}
td.n,th.n{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.t{color:var(--mute);font-size:13px}.why{font-size:13px;margin-top:2px}
a{color:var(--accent)}.bar{width:45%}.bar span{display:block;height:10px;background:var(--accent);border-radius:2px;min-width:2px}
.cols{display:grid;grid-template-columns:1fr 1fr;gap:28px}@media (max-width:760px){.cols{grid-template-columns:1fr}}
details{margin:6px 0}summary{cursor:pointer}details ul{font-size:13px;max-height:340px;overflow:auto}
footer{color:var(--mute);font-size:13px;margin-top:36px}
</style></head><body><main>
<h1>Fair Game</h1>
<p class="sub">Open GitHub bounty issues, filtered for a real payer, still open, agent can do it, and worth it. Run at ${esc(run.ranAt)}.</p>
<div class="tiles">
<div class="tile"><b>${run.counts?.collected ?? 0}</b><span>issues read</span></div>
<div class="tile"><b>${run.counts?.kept ?? 0}</b><span>kept</span></div>
<div class="tile"><b>${run.counts?.dropped ?? 0}</b><span>dropped, each with a reason</span></div>
<div class="tile"><b>${secs(total)}</b><span>total time</span></div>
</div>
${run.counts?.sources ? `<p class="t">Collected by lane: ${Object.entries(run.counts.sources).map(([s, n]) => `${n} ${esc(s)}`).join(", ")}.</p>` : ""}

<h2>Kept leads, best first</h2>
<table><thead><tr><th class="n">#</th><th>Issue</th><th class="n">Reward</th><th>Crowd</th><th class="n">Win</th><th class="n">Hours</th><th class="n">USD/h</th><th>Brief</th></tr></thead>
<tbody>${keptRows || `<tr><td colspan="8">No leads passed every check.</td></tr>`}</tbody></table>

<div class="cols">
<section><h2>Dropped, by check</h2><table><tbody>${checkRows}</tbody></table>
<h2>Dropped, by reason</h2><table><tbody>${reasonRows}</tbody></table></section>
<section><h2>Time per stage</h2><table><tbody>${stageRows}</tbody></table>
<p class="t">Model step: ${esc(run.model)}. GitHub calls: ${esc(run.githubCalls)}.</p></section>
</div>

${raceSection(extra.race)}

${nearMissSection(run.nearMisses)}

${attemptsSection(extra.attempts)}

${speedSection(extra.speed)}

${guildSection(extra.guild)}

<h2>Every dropped issue and why</h2>
${dropLists}

<footer>Public GitHub data only. Fair Game never posts, comments or claims. The Guild payload in out/guild-leads.json is written with dryRun true and never sent.</footer>
</main></body></html>
`;
}

export async function writeDashboard(inPath = "out/latest.json", outPath = "out/index.html") {
  const run = JSON.parse(await readFile(inPath, "utf8"));
  const dir = dirname(inPath);
  const maybe = async (name) => { try { return JSON.parse(await readFile(join(dir, name), "utf8")); } catch { return null; } };
  const extra = { guild: await maybe("guild-dryrun.json"), race: await maybe("race-clock.json"), attempts: await maybe("attempts/index.json"), speed: await maybe("speedrun.json") };
  await writeFile(outPath, renderDashboard(run, extra));
  return outPath;
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const out = await writeDashboard(process.argv[2], process.argv[3]);
  console.log(`Wrote ${out}`);
}
