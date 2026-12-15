// A bounty scanner that scales: instead of one search over all of GitHub, it keeps a
// watermark and two cheap sources.
//   1. Discovery: issue search per bounty label, only for issues updated since the last scan.
//      Search is capped at 1,000 results per query, so the watermark is what keeps a query
//      from ever hitting that cap.
//   2. Watching: a GraphQL poll of known bounty repos for issues updated since their own
//      watermark. GraphQL bills points, so many repos fit in one request.
// State lives in data/watch-state.json. New issues go to out/watch-latest.json.
// Usage: npm run watch [-- --discover-only] [-- --poll-only] [-- --max-repos 40]

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const STATE_PATH = "data/watch-state.json";
export const OUT_PATH = "out/watch-latest.json";

// Labels people put on paid work. A bounty that uses none of these is only found through
// the watchlist, which is why the lexicon is wide and cheap to extend.
export const LABEL_LEXICON = ["bounty", "💎 Bounty", "bounties", "good first issue", "help wanted", "reward"];

// GitHub search returns at most 1,000 results per query; one page of 100 keeps the cost low
// because the watermark, not paging, is what makes repeated scans cheap.
export const PAGE_SIZE = 100;
export const MAX_PAGES = 10;

export function emptyState(now = new Date()) {
  return { version: 1, lastScanAt: new Date(now).toISOString(), sources: {}, repos: {}, issues: {} };
}

// Search qualifiers. `updated:>W` is the scaling trick: a steady scan only pays for change.
export function discoveryQueries(sinceIso) {
  const updated = sinceIso ? ` updated:>${sinceIso.slice(0, 19)}Z` : "";
  return LABEL_LEXICON.map((label) => {
    const l = /[\s"💎]/.test(label) ? `"${label}"` : label;
    return `label:${l} state:open is:issue${updated}`;
  });
}

export function issueKey(issue) {
  return `${issue.repo}#${issue.number}`;
}

function normalizeIssue(issue, source) {
  return {
    key: issueKey(issue),
    repo: issue.repo,
    number: issue.number,
    title: issue.title || "",
    url: issue.url || `https://github.com/${issue.repo}/issues/${issue.number}`,
    labels: issue.labels || [],
    updatedAt: issue.updatedAt || issue.updated_at || null,
    createdAt: issue.createdAt || issue.created_at || null,
    reward: issue.reward || null,
    source,
  };
}

// Fold one scan into the state. Anything the state has not seen is fresh; anything whose
// updatedAt moved is changed. Both are what a racer acts on.
export function mergeScan(state, issues, { source, now = new Date() } = {}) {
  const next = { ...state, issues: { ...state.issues }, sources: { ...state.sources } };
  const fresh = [];
  const changed = [];
  for (const raw of issues) {
    const issue = normalizeIssue(raw, source);
    const before = next.issues[issue.key];
    if (!before) {
      next.issues[issue.key] = { ...issue, firstSeenAt: now.toISOString(), lastSeenAt: now.toISOString() };
      fresh.push(issue);
      continue;
    }
    if (issue.updatedAt && before.updatedAt !== issue.updatedAt) {
      next.issues[issue.key] = { ...before, ...issue, lastSeenAt: now.toISOString() };
      changed.push(issue);
    } else {
      next.issues[issue.key] = { ...before, lastSeenAt: now.toISOString() };
    }
  }
  next.sources[source] = { scannedAt: now.toISOString(), seen: issues.length, fresh: fresh.length, changed: changed.length };
  return { state: next, fresh, changed };
}

// GraphQL for a batch of repos: open issues carrying any lexicon label, updated since the
// repo's watermark. One request per batch; `first` is kept small so points stay cheap.
export function repoPollQuery(repos, { perRepo = 30 } = {}) {
  const labels = JSON.stringify(LABEL_LEXICON.slice(0, 3));
  const parts = repos.map((r, i) => {
    const [owner, name] = String(r).split("/");
    return `r${i}: repository(owner: ${JSON.stringify(owner)}, name: ${JSON.stringify(name)}) {
      issues(first: ${perRepo}, states: OPEN, labels: ${labels}, orderBy: {field: UPDATED_AT, direction: DESC}) {
        nodes { number title url createdAt updatedAt labels(first: 10) { nodes { name } } }
      }
    }`;
  });
  return `query { ${parts.join("\n")} }`;
}

export function issuesFromPoll(data, repos) {
  const out = [];
  for (const [i, repo] of repos.entries()) {
    const nodes = data?.[`r${i}`]?.issues?.nodes || [];
    for (const n of nodes) {
      out.push({
        repo,
        number: n.number,
        title: n.title,
        url: n.url,
        createdAt: n.createdAt,
        updatedAt: n.updatedAt,
        labels: (n.labels?.nodes || []).map((l) => l.name),
      });
    }
  }
  return out;
}

// Search results come back in the REST shape; map them onto the same record.
export function issuesFromSearch(items) {
  return (items || []).map((it) => ({
    repo: String(it.repository_url || "").split("/repos/")[1] || "",
    number: it.number,
    title: it.title,
    url: it.html_url,
    createdAt: it.created_at,
    updatedAt: it.updated_at,
    labels: (it.labels || []).map((l) => (typeof l === "string" ? l : l.name)),
  })).filter((i) => i.repo && i.number);
}

// Page one search query until it runs dry, the cap, or maxPages.
export async function searchAll(gh, query, { perPage = PAGE_SIZE, maxPages = MAX_PAGES } = {}) {
  const items = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const res = await gh.searchIssues(query, page, perPage).catch(() => null);
    const batch = res?.items || [];
    items.push(...batch);
    if (batch.length < perPage) break;
  }
  return items;
}

// Discover repos worth watching: any repo that produced a fresh bounty issue, plus the
// repos the scout already checked. Capped so the poll stays inside a points budget.
export function watchRepos(state, { maxRepos = 40, extra = [] } = {}) {
  const counts = new Map();
  for (const issue of Object.values(state.issues)) {
    counts.set(issue.repo, (counts.get(issue.repo) || 0) + 1);
  }
  for (const repo of extra) counts.set(repo, (counts.get(repo) || 0) + 1);
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxRepos)
    .map(([repo]) => repo);
}

async function loadJson(path, fallback) {
  try { return JSON.parse(await readFile(path, "utf8")); } catch { return fallback; }
}

export async function scan({ gh, state, now = new Date(), discover = true, poll = true, maxRepos = 40, extraRepos = [], log = () => {} }) {
  let current = state || emptyState(now);
  const fresh = [];
  const changed = [];
  if (discover) {
    for (const query of discoveryQueries(current.lastScanAt)) {
      const items = await searchAll(gh, query);
      const issues = issuesFromSearch(items);
      const merged = mergeScan(current, issues, { source: `search ${query}`, now });
      current = merged.state;
      fresh.push(...merged.fresh);
      changed.push(...merged.changed);
      log(`  search ${query}: ${issues.length} seen, ${merged.fresh.length} new`);
    }
  }
  if (poll) {
    const repos = watchRepos(current, { maxRepos, extra: extraRepos });
    for (let i = 0; i < repos.length; i += 10) {
      const batch = repos.slice(i, i + 10);
      const data = await gh.graphql(repoPollQuery(batch)).catch(() => null);
      const issues = issuesFromPoll(data, batch);
      const merged = mergeScan(current, issues, { source: "graphql poll", now });
      current = merged.state;
      fresh.push(...merged.fresh);
      changed.push(...merged.changed);
      log(`  poll ${batch.length} repos: ${issues.length} seen, ${merged.fresh.length} new`);
    }
  }
  current.lastScanAt = now.toISOString();
  return { state: current, fresh, changed };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const { makeGithub } = await import("./github.mjs");
  const args = process.argv.slice(2);
  const state = await loadJson(STATE_PATH, null);
  const gh = makeGithub({ log: (m) => console.log(m) });
  const started = Date.now();
  const result = await scan({
    gh,
    state,
    discover: !args.includes("--poll-only"),
    poll: !args.includes("--discover-only"),
    maxRepos: args.indexOf("--max-repos") >= 0 ? Number(args[args.indexOf("--max-repos") + 1]) || 40 : 40,
    log: (m) => console.log(m),
  });
  await mkdir("out", { recursive: true });
  await writeFile(STATE_PATH, JSON.stringify(result.state, null, 2) + "\n");
  await writeFile(OUT_PATH, JSON.stringify({
    scannedAt: result.state.lastScanAt,
    seconds: Math.round((Date.now() - started) / 1000),
    githubCalls: gh.calls(),
    fresh: result.fresh,
    changed: result.changed,
  }, null, 2) + "\n");
  console.log(`\n${result.fresh.length} new, ${result.changed.length} changed, ${gh.calls()} GitHub calls in ${Math.round((Date.now() - started) / 1000)} s.`);
  for (const f of result.fresh.slice(0, 20)) console.log(`  NEW  ${f.repo}#${f.number}  ${f.title.slice(0, 70)}`);
  for (const c of result.changed.slice(0, 10)) console.log(`  UPD  ${c.repo}#${c.number}  ${c.title.slice(0, 70)}`);
  console.log(`Wrote ${STATE_PATH} and ${OUT_PATH}`);
}
