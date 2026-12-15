// The Fair Game pipeline: collect, cheap checks, crowding, model step, rank, Guild payload.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { repoOfIssue } from "./github.mjs";
import { IDLE_DAYS, parseReward, checkRepo, checkIssue, countCrowd, checkCrowd, checkWorth, worthPerHour, winChance, oneLine, CHECKS, MIN_WORTH_PER_HOUR, MIN_EXPECTED_USD, PAID_LABEL, BOUNTY_LABEL, BOARD_SIZE, DONE_MIN_STARS } from "./checks.mjs";
import { guildPayload } from "./guild.mjs";
import { writeBriefs } from "./briefs.mjs";
import { nearMisses, secondPassCandidates } from "./nearmiss.mjs";

// Algora's 💎 Bounty label first, then the plain "bounty" label to fill the sample.
// Assigned and already-paid issues are dropped by the query itself: checkIssue would drop them
// anyway, and every dropped issue saves the repo lookups behind it.
// One repo of machine-made tasks is left out to save calls.
export const DEFAULT_QUERIES = [
  `label:"${BOUNTY_LABEL}" state:open is:issue no:assignee -label:"${PAID_LABEL}" -repo:limitlessprojects/Go-Hybrid`,
  `label:bounty state:open is:issue no:assignee -label:"${PAID_LABEL}" -repo:limitlessprojects/Go-Hybrid`,
];
const CACHE_TTL = 24 * 3_600_000;

// Repos Fair Game never collects or polls: machine-made task feeds.
export const EXCLUDED_REPOS = new Set(["limitlessprojects/Go-Hybrid"]);

async function readJson(path, fallback) {
  try { return JSON.parse(await readFile(path, "utf8")); } catch { return fallback; }
}
async function writeJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(value, null, 2) + "\n");
}

function normalizeIssue(i, source) {
  return {
    source,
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
  };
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
  return [...seen.values()].slice(0, limit).map((i) => normalizeIssue(i, "github-search"));
}

// Discovery: GitHub search, the scarce bucket (about 30 calls a minute). Its job is to find repos
// and new issues. With a `since` watermark (YYYY-MM-DD) it only sees issues updated since then;
// monitoring covers the rest of every known repo.
export async function discover(gh, { queries = DEFAULT_QUERIES, limit = 200, since = null } = {}) {
  const effective = since ? queries.map((x) => `${x} updated:>=${since}`) : queries;
  const issues = await collect(gh, { queries: effective, limit });
  return { issues, repos: [...new Set(issues.map((i) => i.repo).filter(Boolean))] };
}

const ISSUE_BITS = `fragment IssueBits on Issue {
  number title body url state updatedAt createdAt
  repository { nameWithOwner }
  assignees(first: 100) { nodes { login } }
  labels(first: 30) { nodes { name } }
  comments { totalCount }
}`;

function issueFromGql(n, source) {
  return {
    source,
    url: n.url,
    repo: n.repository?.nameWithOwner || null,
    number: n.number,
    title: n.title,
    body: String(n.body || "").slice(0, 8000),
    labels: (n.labels?.nodes || []).map((l) => l.name),
    state: String(n.state || "").toLowerCase(),
    assignees: (n.assignees?.nodes || []).map((a) => ({ login: a.login })),
    comments_count: n.comments?.totalCount,
    updated_at: n.updatedAt,
    created_at: n.createdAt,
  };
}

// Monitoring: every known repo's open bounty issues, one GraphQL request per REPO_BATCH repos.
// GraphQL bills points, not requests, so this lives in the wide bucket while search stays scarce.
// Two label connections per repo stand in for an OR: the REST issues endpoint's labels parameter
// is AND, so one call cannot ask for both labels. Assigned, paid and closed issues are skipped
// here, mirroring the discovery query.
export async function monitor(gh, repos, { log = () => {} } = {}) {
  const todo = repos.filter((r) => r && !EXCLUDED_REPOS.has(r));
  const out = [];
  for (let i = 0; i < todo.length; i += REPO_BATCH) {
    const batch = todo.slice(i, i + REPO_BATCH);
    const parts = batch.map((name, idx) => {
      const [owner, repo] = name.split("/");
      return `m${idx}: repository(owner: ${q(owner)}, name: ${q(repo)}) {
        a: issues(labels: [${q(BOUNTY_LABEL)}], states: [OPEN], first: 100, orderBy: { field: CREATED_AT, direction: DESC }) { nodes { ...IssueBits } }
        b: issues(labels: ["bounty"], states: [OPEN], first: 100, orderBy: { field: CREATED_AT, direction: DESC }) { nodes { ...IssueBits } }
      }`;
    });
    const data = await gh.graphql(`query { ${parts.join(" ")} } ${ISSUE_BITS}`);
    batch.forEach((name, idx) => {
      const r = data?.[`m${idx}`];
      if (!r) return;
      const seen = new Set();
      for (const n of [...(r.a?.nodes || []), ...(r.b?.nodes || [])]) {
        const issue = issueFromGql(n, "repo-poll");
        if (!issue.url || seen.has(issue.url)) continue;
        seen.add(issue.url);
        if (issue.state !== "open" || issue.assignees.length || issue.labels.includes(PAID_LABEL)) continue;
        out.push(issue);
      }
    });
    log(`  ${Math.min(i + REPO_BATCH, todo.length)} of ${todo.length} known repos polled`);
  }
  return out;
}

// Repo facts come from one GraphQL request per ~40 repos: repo metadata, the paid count and the
// completed-bounty count in one aliased query. GraphQL bills points, not requests, so this
// replaces roughly one REST search call per repo.
// The completed-bounty count is an approximation of the REST search's
// `is:closed reason:completed linked:pr` count: GraphQL connections cannot filter by linked PR,
// so it counts the newest 50 closed bounty issues per label that a pull request reference closed.
// Two label connections stand in for the search's OR, and the larger count wins so an issue with
// both labels is not counted twice.
export const REPO_BATCH = 40;

function repoFromGql(r) {
  if (!r) return null;
  return {
    full_name: r.nameWithOwner,
    fork: r.fork,
    archived: r.isArchived,
    pushed_at: r.pushedAt,
    parent: r.parent ? { full_name: r.parent.nameWithOwner } : null,
    owner: { login: r.owner?.login, type: r.owner?.__typename },
    stargazers_count: r.stargazerCount,
    language: r.language?.name || null,
  };
}

const q = (s) => JSON.stringify(String(s));

// One aliased query per batch of repos. Missing repos come back null and are cached as gone.
// The completed-bounty signal counts only closed bounty issues whose closing pull request was
// merged: a linked PR that was never merged is not evidence of a payer. The open-bounty count
// comes from the repo itself, not from the sample, so a bounty board cannot hide extra issues
// outside the sample.
function repoQueryBatch(names) {
  const parts = names.map((name, i) => {
    const [owner, repo] = name.split("/");
    return `r${i}: repository(owner: ${q(owner)}, name: ${q(repo)}) {
      nameWithOwner isFork isArchived pushedAt stargazerCount
      owner { login __typename } parent { nameWithOwner } primaryLanguage { name }
      paid: issues(labels: [${q(PAID_LABEL)}], states: [OPEN, CLOSED]) { totalCount }
      paidLast: issues(labels: [${q(PAID_LABEL)}], states: [OPEN, CLOSED], first: 1, orderBy: { field: UPDATED_AT, direction: DESC }) { nodes { updatedAt } }
      openA: issues(labels: ["bounty"], states: [OPEN]) { totalCount }
      openB: issues(labels: [${q(BOUNTY_LABEL)}], states: [OPEN]) { totalCount }
      closedA: issues(labels: ["bounty"], states: [CLOSED], first: 50, orderBy: { field: UPDATED_AT, direction: DESC }) {
        totalCount nodes { updatedAt closedByPullRequestsReferences(first: 3) { nodes { merged } } }
      }
      closedB: issues(labels: [${q(BOUNTY_LABEL)}], states: [CLOSED], first: 50, orderBy: { field: UPDATED_AT, direction: DESC }) {
        totalCount nodes { updatedAt closedByPullRequestsReferences(first: 3) { nodes { merged } } }
      }
    }`;
  });
  return `query { ${parts.join(" ")} }`;
}

function mergedCloseCount(conn) {
  return (conn?.nodes || []).filter((n) => (n?.closedByPullRequestsReferences?.nodes || []).some((p) => p?.merged === true)).length;
}

// The newest date any payment evidence carries: a 💰 Rewarded issue updated, or a closed bounty
// issue whose closing PR merged. checkRepo uses it to drop repos that paid once long ago.
function lastPaidFromGql(r) {
  const dates = [];
  const paidAt = r?.paidLast?.nodes?.[0]?.updatedAt;
  if (paidAt) dates.push(paidAt);
  for (const conn of [r?.closedA, r?.closedB]) {
    for (const n of conn?.nodes || []) {
      if ((n?.closedByPullRequestsReferences?.nodes || []).some((p) => p?.merged === true) && n.updatedAt) dates.push(n.updatedAt);
    }
  }
  return dates.sort().pop() || null;
}

function factsFromGql(r, now) {
  const repo = repoFromGql(r);
  if (!r) return { repo, paidCount: 0, doneCount: 0, openBounties: 0, lastPaidAt: null };
  const idle = now - Date.parse(r.pushedAt || 0) > IDLE_DAYS * 86_400_000;
  const paidCount = r.paid?.totalCount || 0;
  const openBounties = Math.max(r.openA?.totalCount || 0, r.openB?.totalCount || 0);
  let doneCount = 0;
  if (!r.fork && !r.isArchived && !idle && paidCount === 0) {
    doneCount = Math.max(mergedCloseCount(r.closedA), mergedCloseCount(r.closedB));
  }
  return { repo, paidCount, doneCount, openBounties, lastPaidAt: lastPaidFromGql(r) };
}

export async function repoFacts(gh, names, cachePath, now = Date.now(), log = () => {}) {
  const cache = await readJson(cachePath, {});
  // A cache entry missing doneCount, openBounties or lastPaidAt is from an older run; it is re-checked once.
  const todo = names.filter((n) => !(cache[n] && now - cache[n].checkedAt < CACHE_TTL && cache[n].doneCount != null && cache[n].openBounties != null && cache[n].lastPaidAt !== undefined));
  for (let i = 0; i < todo.length; i += REPO_BATCH) {
    const batch = todo.slice(i, i + REPO_BATCH);
    const data = await gh.graphql(repoQueryBatch(batch));
    batch.forEach((name, idx) => {
      cache[name] = { ...factsFromGql(data?.[`r${idx}`] || null, now), checkedAt: now };
    });
    await writeJson(cachePath, cache);
    log(`  ${Math.min(i + REPO_BATCH, todo.length)} of ${todo.length} repos checked`);
  }
  await writeJson(cachePath, cache);
  return { cache, fetched: todo.length };
}

// Comments and timeline of one issue: who is trying, linked pull requests, and a reward the bounty bot states.
function applyCrowd(lead, comments, timeline) {
  lead.crowdKnown = Array.isArray(comments) && Array.isArray(timeline);
  lead.crowd = countCrowd(comments || [], timeline || []);
  if (!lead.reward) for (const c of comments || []) { lead.reward = parseReward({ title: "", body: c?.user?.type === "Bot" ? c.body : "" }); if (lead.reward) break; }
  lead.comments = (comments || []).filter((c) => c?.user?.type !== "Bot").map((c) => ({ user: c.user?.login || "?", body: String(c.body || "") }));
  lead.botComments = (comments || []).filter((c) => c?.user?.type === "Bot").map((c) => ({ user: c.user?.login || "?", body: String(c.body || "") }));
}

// One REST call pair per issue. Used as the fallback when the batch below cannot answer.
async function readCrowd(gh, lead) {
  const [comments, timeline] = await Promise.all([
    gh.comments(lead.repo, lead.number).catch(() => null),
    gh.timeline(lead.repo, lead.number).catch(() => null),
  ]);
  applyCrowd(lead, comments, timeline);
}

// Crowding in one GraphQL request per CROWD_BATCH issues, the points bucket, instead of two REST
// calls per issue. The cross-referenced pull requests come through the timeline the same way.
// Any issue the batch cannot answer falls back to the REST pair.
export const CROWD_BATCH = 20;

function crowdQueryBatch(leads) {
  const parts = leads.map((l, i) => {
    const [owner, repo] = l.repo.split("/");
    return `c${i}: repository(owner: ${q(owner)}, name: ${q(repo)}) {
      issue(number: ${l.number}) {
        comments(first: 100) { nodes { author { login __typename } body createdAt } }
        timelineItems(first: 100, itemTypes: [CROSS_REFERENCED_EVENT]) {
          nodes { ... on CrossReferencedEvent { source { ... on PullRequest { url state mergedAt createdAt } } } }
        }
      }
    }`;
  });
  return `query { ${parts.join(" ")} }`;
}

export function crowdFromGql(issueNode) {
  const comments = (issueNode?.comments?.nodes || []).filter(Boolean).map((c) => ({
    user: { login: c.author?.login || "", type: c.author?.__typename || "" },
    body: String(c.body || ""),
    created_at: c.createdAt,
  }));
  const timeline = (issueNode?.timelineItems?.nodes || []).filter(Boolean).map((e) => {
    const pr = e.source;
    if (!pr?.url) return null;
    return {
      event: "cross-referenced",
      source: { issue: {
        html_url: pr.url,
        state: String(pr.state || "").toLowerCase(),
        // REST puts the pull_request object on every cross-referenced PR, open or merged;
        // merged_at tells them apart. countCrowd needs the object present.
        pull_request: { merged_at: pr.mergedAt || null },
        created_at: pr.createdAt,
      } },
    };
  }).filter(Boolean);
  return { comments, timeline };
}

export async function readCrowdAll(gh, leads, { batch = CROWD_BATCH, log = () => {} } = {}) {
  const todo = leads.filter((l) => l.crowdKnown == null);
  for (let i = 0; i < todo.length; i += batch) {
    const slice = todo.slice(i, i + batch);
    const data = typeof gh.graphql === "function" ? await gh.graphql(crowdQueryBatch(slice)).catch(() => null) : null;
    for (const [idx, lead] of slice.entries()) {
      const node = data?.[`c${idx}`]?.issue;
      if (node) {
        const { comments, timeline } = crowdFromGql(node);
        applyCrowd(lead, comments, timeline);
      } else {
        await readCrowd(gh, lead);
      }
    }
    log(`  crowd read for ${Math.min(i + batch, todo.length)} of ${todo.length} issues`);
  }
}

export async function runScout({ gh, ranker, sample, saveSample, limit, fullDiscovery = false, briefTop = 5, nearMissPass = 40, cachePath = "data/repo-cache.json", outDir = "out", log = console.log, now = Date.now() }) {
  const t = {};
  const mark = (k, start) => { t[k] = Date.now() - start; };

  let start = Date.now();
  let issues;
  const universePath = join(dirname(cachePath), "known-repos.json");
  if (sample) {
    issues = (await readJson(sample, null))?.issues;
    if (!issues) throw new Error(`Could not read the sample at ${sample}`);
  } else {
    // Discovery finds repos and fresh issues in the search bucket; monitoring reads every known
    // repo in the points bucket. The universe file remembers the repos and the watermark.
    const universe = await readJson(universePath, { repos: [], discoveredAt: null });
    const since = !fullDiscovery && universe.discoveredAt ? String(universe.discoveredAt).slice(0, 10) : null;
    const disc = await discover(gh, { limit, since });
    // Poll the union so a repo seen for the first time yields its whole open backlog now,
    // not on the next run; the search hits from this run are deduped below.
    const known = [...new Set([...universe.repos, ...disc.repos])].sort();
    // Archived repos and forks cannot pay a bounty, so they are not polled. They stay in the
    // universe: discovery brings a revived repo back through search if it matters again.
    const repoCache = await readJson(cachePath, {});
    const pollable = known.filter((n) => {
      const r = repoCache[n]?.repo;
      return !(r && (r.archived || r.fork));
    });
    const polled = await monitor(gh, pollable, { log });
    const byUrl = new Map();
    for (const i of [...disc.issues, ...polled]) if (!byUrl.has(i.url)) byUrl.set(i.url, i);
    issues = [...byUrl.values()];
    universe.repos = known;
    universe.discoveredAt = new Date(now).toISOString();
    await writeJson(universePath, universe);
    log(`Discovery: ${disc.issues.length} issues from search (${since ? "updated since " + since : "full sweep"}); monitoring: ${polled.length} issues from ${pollable.length} of ${known.length} known repos.`);
    if (saveSample) await writeJson(saveSample, { queries: DEFAULT_QUERIES, savedAt: new Date(now).toISOString(), issues });
  }
  mark("collect", start);
  const sourceCounts = {};
  for (const i of issues) sourceCounts[i.source || "github-search"] = (sourceCounts[i.source || "github-search"] || 0) + 1;
  log(`Collected ${issues.length} open bounty issues${sample ? " from the saved sample" : ""}${Object.keys(sourceCounts).length ? " (" + Object.entries(sourceCounts).map(([s, n]) => `${n} ${s}`).join(", ") + ")" : ""}.`);

  start = Date.now();
  const names = [...new Set(issues.map((i) => i.repo).filter(Boolean))];
  const { cache, fetched } = await repoFacts(gh, names, cachePath, now, log);
  mark("repoChecks", start);
  log(`Checked ${names.length} repos (${fetched} new, ${names.length - fetched} from cache).`);

  const openBounties = {};
  for (const i of issues) openBounties[i.repo] = (openBounties[i.repo] || 0) + 1;
  const leads = issues.map((i) => {
    const facts = cache[i.repo] || { repo: null, paidCount: 0, doneCount: 0 };
    const repoOpen = Math.max(openBounties[i.repo] || 0, facts.openBounties || 0);
    const reward = parseReward(i);
    const issueCheck = checkIssue(i);
    let repoCheck = checkRepo(facts.repo, facts.paidCount, now, facts.doneCount || 0, repoOpen, facts.lastPaidAt || null);
    // First-time payer: a repo with no payment history can still pay its first bounty. When it is
    // a real, live project under the board limit, the issue states a reward, and the repo has
    // DONE_MIN_STARS stars, the lead goes on to the model, which already judges payer_real.
    // A repo that did pay before but not recently is not a first timer; the recency drop stands.
    const firstTimePayer = !repoCheck.ok
      && repoCheck.reason === "no past paid or completed bounties in the repo"
      && issueCheck.ok
      && facts.repo && !facts.repo.fork && !facts.repo.archived
      && now - Date.parse(facts.repo.pushed_at || 0) <= IDLE_DAYS * 86_400_000
      && !(facts.paidCount > 0) && !(facts.doneCount > 0)
      && repoOpen < BOARD_SIZE
      && (facts.repo.stargazers_count || 0) >= DONE_MIN_STARS
      && reward != null;
    if (firstTimePayer) repoCheck = { ok: true, firstTimePayer: true };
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
      firstTimePayer,
      repoFacts: facts.repo ? `${facts.repo.owner?.type || "?"} repo, ${facts.repo.stargazers_count || 0} stars, ${facts.repo.language || "unknown language"}, last push ${String(facts.repo.pushed_at || "").slice(0, 10)}, ${facts.paidCount} paid bounties (💰 Rewarded), ${facts.doneCount || 0} bounty issues closed by a merged PR, ${repoOpen} open bounty issues${facts.lastPaidAt ? ", last payment evidence " + String(facts.lastPaidAt).slice(0, 10) : ""}${firstTimePayer ? ", first-time payer candidate: no payment history, admitted on stars, open count and a stated reward" : ""}` : "repo not found",
      reward,
      crowd: { attempts: 0, claims: 0, openPrs: 0, mergedPrs: 0 },
      dropped: drop,
      dropCheck,
      droppedAt: drop ? "cheap checks" : null,
    };
  });

  start = Date.now();
  const survivors = leads.filter((l) => !l.dropped);
  await readCrowdAll(gh, survivors, { log });
  for (const lead of survivors) {
    const crowdCheck = checkCrowd(lead.crowd);
    if (!crowdCheck.ok) { lead.dropped = crowdCheck.reason; lead.dropCheck = "open"; lead.droppedAt = "crowding"; }
  }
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
  await readCrowdAll(gh, needCrowd, { log });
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
    counts: { collected: leads.length, kept: kept.length, dropped: leads.length - kept.length, sources: sourceCounts },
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
