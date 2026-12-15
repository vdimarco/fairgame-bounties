// The Fair Game pipeline: collect, cheap checks, crowding, model step, rank, Guild payload.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { repoOfIssue } from "./github.mjs";
import { IDLE_DAYS, parseReward, checkRepo, checkIssue, countCrowd, checkCrowd, checkWorth, worthPerHour, winChance, oneLine, CHECKS, MIN_WORTH_PER_HOUR, MIN_EXPECTED_USD, PAID_LABEL, BOUNTY_LABEL } from "./checks.mjs";
import { guildPayload } from "./guild.mjs";
import { mapPool } from "./pool.mjs";
import { writeBriefs } from "./briefs.mjs";
import { nearMisses, secondPassCandidates } from "./nearmiss.mjs";

// Algora's 💎 Bounty label first, then the plain "bounty" label to fill the sample.
// One repo of machine-made tasks is left out to save calls.
export const DEFAULT_QUERIES = [
  `label:"${BOUNTY_LABEL}" state:open is:issue -repo:limitlessprojects/Go-Hybrid`,
  `label:bounty state:open is:issue -repo:limitlessprojects/Go-Hybrid`,
];
const CACHE_TTL = 24 * 3_600_000;

async function readJson(path, fallback) {
  try { return JSON.parse(await readFile(path, "utf8")); } catch { return fallback; }
}
async function writeJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(value, null, 2) + "\n");
}

export async function collect(gh, { queries = DEFAULT_QUERIES, limit = 200 } = {}) {
  const seen = new Map();
  for (const query of queries) {
    let got = 0;
    for (let page = 1; seen.size < limit && page <= 10; page += 1) {
      const res = await gh.searchIssues(query, page, 100);
      const items = res?.items || [];
      for (const i of items) if (!seen.has(i.html_url)) seen.set(i.html_url, i);
      got += items.length;
      if (!items.length || got >= (res?.total_count || 0)) break;
    }
    if (seen.size >= limit) break;
  }
  return [...seen.values()].slice(0, limit).map((i) => ({
    source: "github-search",
    url: i.html_url,
    repo: repoOfIssue(i),
    number: i.number,
    title: i.title,
    body: String(i.body || "").slice(0, 8000),
    labels: (i.labels || []).map((l) => l.name),
    state: i.state,
    assignees: (i.assignees || []).map((a) => ({ login: a.login })),
    comments_count: i.comments,
    updated_at: i.updated_at,
    created_at: i.created_at,
  }));
}

function trimRepo(r) {
  if (!r) return null;
  return {
    full_name: r.full_name, fork: r.fork, archived: r.archived, pushed_at: r.pushed_at,
    parent: r.parent ? { full_name: r.parent.full_name } : null,
    owner: { login: r.owner?.login, type: r.owner?.type },
    stargazers_count: r.stargazers_count, language: r.language,
  };
}

// Repo facts come from repository search, several repos per call, so a run needs few calls.
// Paid count is one issue search per live repo. Results are cached for a day.
export async function repoFacts(gh, names, cachePath, now = Date.now(), log = () => {}) {
  const cache = await readJson(cachePath, {});
  const todo = names.filter((n) => !(cache[n] && now - cache[n].checkedAt < CACHE_TTL));
  const found = new Map();
  for (let i = 0; i < todo.length; ) {
    const batch = [];
    while (i < todo.length && (batch.join(" ").length + todo[i].length < 200)) batch.push(todo[i++]);
    if (!batch.length) batch.push(todo[i++]);
    const res = await gh.searchRepos(batch);
    for (const r of res?.items || []) found.set(r.full_name.toLowerCase(), trimRepo(r));
  }
  let checked = 0;
  for (const name of todo) {
    const repo = found.get(name.toLowerCase()) || null;
    const idle = repo && now - Date.parse(repo.pushed_at || 0) > IDLE_DAYS * 86_400_000;
    let paidCount = 0;
    if (repo && !repo.fork && !repo.archived && !idle) {
      const res = await gh.searchIssues(`repo:${name} label:"${PAID_LABEL}" is:issue`, 1, 1);
      paidCount = res?.total_count || 0;
    }
    cache[name] = { repo, paidCount, checkedAt: now };
    checked += 1;
    if (checked % 25 === 0) { await writeJson(cachePath, cache); log(`  ${checked} repos checked so far`); }
  }
  // Second payer signal, for live repos with no 💰 Rewarded issues: past bounty issues closed as
  // completed with a linked pull request. Fills in older cache entries that lack it.
  let doneChecked = 0;
  for (const name of names) {
    const f = cache[name];
    if (!f || f.doneCount != null) continue;
    const idle = f.repo && now - Date.parse(f.repo.pushed_at || 0) > IDLE_DAYS * 86_400_000;
    f.doneCount = 0;
    if (f.repo && !f.repo.fork && !f.repo.archived && !idle && !(f.paidCount > 0)) {
      const res = await gh.searchIssues(`repo:${name} is:issue is:closed reason:completed linked:pr label:bounty,"${BOUNTY_LABEL}"`, 1, 1);
      f.doneCount = res?.total_count || 0;
      doneChecked += 1;
      if (doneChecked % 25 === 0) { await writeJson(cachePath, cache); log(`  ${doneChecked} repos checked for completed bounties`); }
    }
  }
  await writeJson(cachePath, cache);
  return { cache, fetched: todo.length };
}

// Comments and timeline of one issue: who is trying, linked pull requests, and a reward the bounty bot states.
async function readCrowd(gh, lead) {
  const [comments, timeline] = await Promise.all([
    gh.comments(lead.repo, lead.number).catch(() => null),
    gh.timeline(lead.repo, lead.number).catch(() => null),
  ]);
  lead.crowdKnown = Array.isArray(comments) && Array.isArray(timeline);
  lead.crowd = countCrowd(comments || [], timeline || []);
  if (!lead.reward) for (const c of comments || []) { lead.reward = parseReward({ title: "", body: c?.user?.type === "Bot" ? c.body : "" }); if (lead.reward) break; }
  lead.comments = (comments || []).filter((c) => c?.user?.type !== "Bot").map((c) => ({ user: c.user?.login || "?", body: String(c.body || "") }));
  lead.botComments = (comments || []).filter((c) => c?.user?.type === "Bot").map((c) => ({ user: c.user?.login || "?", body: String(c.body || "") }));
}

export async function runScout({ gh, ranker, sample, saveSample, limit, crowdConcurrency = 8, briefTop = 5, nearMissPass = 40, cachePath = "data/repo-cache.json", outDir = "out", log = console.log, now = Date.now() }) {
  const t = {};
  const mark = (k, start) => { t[k] = Date.now() - start; };

  let start = Date.now();
  let issues;
  if (sample) {
    issues = (await readJson(sample, null))?.issues;
    if (!issues) throw new Error(`Could not read the sample at ${sample}`);
  } else {
    issues = await collect(gh, { limit });
    if (saveSample) await writeJson(saveSample, { queries: DEFAULT_QUERIES, savedAt: new Date(now).toISOString(), issues });
  }
  mark("collect", start);
  log(`Collected ${issues.length} open bounty issues${sample ? " from the saved sample" : ""}.`);

  start = Date.now();
  const names = [...new Set(issues.map((i) => i.repo).filter(Boolean))];
  const { cache, fetched } = await repoFacts(gh, names, cachePath, now, log);
  mark("repoChecks", start);
  log(`Checked ${names.length} repos (${fetched} new, ${names.length - fetched} from cache).`);

  const openBounties = {};
  for (const i of issues) openBounties[i.repo] = (openBounties[i.repo] || 0) + 1;
  const leads = issues.map((i) => {
    const facts = cache[i.repo] || { repo: null, paidCount: 0, doneCount: 0 };
    const repoCheck = checkRepo(facts.repo, facts.paidCount, now, facts.doneCount || 0, openBounties[i.repo] || 0);
    const issueCheck = checkIssue(i);
    const drop = !repoCheck.ok ? repoCheck.reason : !issueCheck.ok ? issueCheck.reason : null;
    const dropCheck = !repoCheck.ok ? "payer" : !issueCheck.ok ? "open" : null;
    return {
      ...i,
      source: i.source || "github-search",
      repoFound: Boolean(facts.repo),
      repoFail: repoCheck.ok ? null : repoCheck.reason,
      issueFail: issueCheck.ok ? null : issueCheck.reason,
      paidCount: facts.paidCount,
      doneCount: facts.doneCount || 0,
      repoFacts: facts.repo ? `${facts.repo.owner?.type || "?"} repo, ${facts.repo.stargazers_count || 0} stars, ${facts.repo.language || "unknown language"}, last push ${String(facts.repo.pushed_at || "").slice(0, 10)}, ${facts.paidCount} paid bounties (💰 Rewarded), ${facts.doneCount || 0} bounty issues closed as completed with a linked PR` : "repo not found",
      reward: parseReward(i),
      crowd: { attempts: 0, claims: 0, openPrs: 0, mergedPrs: 0 },
      dropped: drop,
      dropCheck,
      droppedAt: drop ? "cheap checks" : null,
    };
  });

  start = Date.now();
  const survivors = leads.filter((l) => !l.dropped);
  await mapPool(survivors, async (lead) => {
    await readCrowd(gh, lead);
    const crowdCheck = checkCrowd(lead.crowd);
    if (!crowdCheck.ok) { lead.dropped = crowdCheck.reason; lead.dropCheck = "open"; lead.droppedAt = "crowding"; }
  }, crowdConcurrency);
  mark("crowding", start);

  start = Date.now();
  const crowdUnread = survivors.filter((l) => !l.crowdKnown).length;
  const toModel = leads.filter((l) => !l.dropped);
  let modelNote = "skipped";
  const modelStats = { calls: 0, validFirstTry: 0, validAfterRetry: 0, failed: 0, servedBy: [], msEach: [] };
  if (ranker?.ready && toModel.length) {
    const results = await ranker.rankAll(toModel);
    const servedBy = new Set();
    toModel.forEach((lead, i) => {
      const r = results[i];
      modelStats.calls += 1;
      if (r?.servedBy) servedBy.add(r.servedBy);
      if (r?.ms) modelStats.msEach.push(r.ms);
      if (!r?.ok) { modelStats.failed += 1; lead.modelError = r?.error || "no answer"; return; }
      if (r.retried) modelStats.validAfterRetry += 1; else modelStats.validFirstTry += 1;
      lead.verdict = r.verdict;
      if (!lead.reward && r.verdict.reward > 0 && r.verdict.currency) lead.reward = { amount: r.verdict.reward, currency: r.verdict.currency };
      const no = [["payer_real", "payer"], ["still_open", "open"], ["agent_can_do", "agent"]].find(([k]) => r.verdict[k] === "no");
      if (no) { lead.dropped = oneLine(r.verdict.reason); lead.dropCheck = no[1]; lead.droppedAt = "model"; }
    });
    modelStats.servedBy = [...servedBy];
    modelNote = `${toModel.length} calls, ${modelStats.validFirstTry + modelStats.validAfterRetry} valid JSON (${modelStats.validAfterRetry} after retry), ${modelStats.failed} failed, served by ${modelStats.servedBy.join(", ") || "unknown"}`;
  }
  mark("model", start);

  // Worth it: needs a stated reward, and enough expected USD per hour once the model gives hours.
  for (const l of leads.filter((x) => !x.dropped)) {
    const w = checkWorth(l.reward, l.crowd, l.verdict?.effort_hours || null);
    if (!w.ok) { l.dropped = w.reason; l.dropCheck = "worth"; l.droppedAt = "worth"; }
  }

  const kept = leads.filter((l) => !l.dropped).map((l) => {
    const hours = l.verdict?.effort_hours || null;
    return { ...l, winChance: Math.round(winChance(l.crowd) * 100) / 100, worthPerHour: worthPerHour(l.reward, l.crowd, hours) };
  });
  kept.sort((a, b) => (b.worthPerHour ?? -1) - (a.worthPerHour ?? -1) || (b.reward?.amount || 0) * b.winChance - (a.reward?.amount || 0) * a.winChance);

  // Every drop is filed under one of the four checks, with a one-line reason.
  const droppedLeads = leads.filter((x) => x.dropped);
  for (const l of droppedLeads) { l.dropped = oneLine(l.dropped); l.dropCheck = l.dropCheck || "open"; }
  const dropCounts = {};
  const checkCounts = Object.fromEntries(Object.values(CHECKS).map((c) => [c, 0]));
  for (const l of droppedLeads) {
    const general = l.droppedAt === "model" ? "model: " + l.dropCheck.replace("payer", "payer not real").replace("open", "not open").replace("agent", "too unclear or big for an agent") : l.dropped.replace(/ \d{4}-\d{2}-\d{2}$/, "").replace(/^copy of .*/, "copy of another repo (fork)").replace(/^bounty board: .*/, "bounty board (20+ open bounties, none paid)").replace(/^assigned to .*/, "assigned to someone").replace(/^expected payout .*/, `expected payout below ${MIN_EXPECTED_USD} USD (crowded or small)`).replace(/^expected [0-9].*/, `expected USD/h below ${MIN_WORTH_PER_HOUR}`);
    const key = `${CHECKS[l.dropCheck]}: ${general}`;
    dropCounts[key] = (dropCounts[key] || 0) + 1;
    checkCounts[CHECKS[l.dropCheck]] += 1;
  }

  // Near misses. Leads dropped early get their other checks in a second pass, so "failed exactly one
  // check" is measured, not assumed. The pass only records facts; it never changes what was kept.
  start = Date.now();
  const second = ranker?.ready && nearMissPass > 0 ? secondPassCandidates(leads, nearMissPass) : [];
  const needCrowd = second.filter((l) => l.crowdKnown == null);
  await mapPool(needCrowd, (lead) => readCrowd(gh, lead), crowdConcurrency);
  const needModel = second.filter((l) => !l.verdict && l.crowdKnown);
  if (needModel.length) {
    const results = await ranker.rankAll(needModel);
    needModel.forEach((lead, i) => {
      const r = results[i];
      if (!r?.ok) { lead.modelError = r?.error || "no answer"; return; }
      lead.verdict = r.verdict;
      if (!lead.reward && r.verdict.reward > 0 && r.verdict.currency) lead.reward = { amount: r.verdict.reward, currency: r.verdict.currency };
    });
  }
  const near = nearMisses(leads.filter((l) => l.dropped), 10);
  mark("nearMiss", start);
  log(`Near misses: ${near.count} leads failed exactly one check (second pass: ${needCrowd.length} crowd reads, ${needModel.length} model calls).`);

  start = Date.now();
  const briefs = briefTop > 0 ? await writeBriefs({ leads: kept, gh, ranker, outDir, top: briefTop, log }) : [];
  mark("briefs", start);
  const modelUse = ranker?.stats ? ranker.stats() : { calls: 0, costUsd: 0 };

  const stamp = new Date(now).toISOString().replace(/[:.]/g, "-");
  const run = {
    ranAt: new Date(now).toISOString(),
    timingsMs: t,
    githubCalls: gh.calls(),
    model: modelNote,
    modelStats,
    modelUse,
    crowdUnread,
    counts: { collected: leads.length, kept: kept.length, dropped: leads.length - kept.length },
    checkCounts,
    dropCounts,
    briefs,
    nearMisses: { count: near.count, secondPass: { crowdReads: needCrowd.length, modelCalls: needModel.length }, top: near.top, all: near.all },
    kept: kept.map(({ body, comments, botComments, ...rest }) => rest),
    dropped: droppedLeads.map((l) => ({ url: l.url, title: l.title, source: l.source, check: CHECKS[l.dropCheck], reason: l.dropped, stage: l.droppedAt })),
  };
  await writeJson(`${outDir}/run-${stamp}.json`, run);
  await writeJson(`${outDir}/latest.json`, run);
  await writeJson(`${outDir}/guild-leads.json`, guildPayload(kept));
  return run;
}
