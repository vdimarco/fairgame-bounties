import { test } from "node:test";
import assert from "node:assert/strict";
import {
  emptyState, discoveryQueries, mergeScan, repoPollQuery, issuesFromPoll, issuesFromSearch,
  watchRepos, searchAll, scan, LABEL_LEXICON,
} from "../src/watch.mjs";

const issue = (n, extra = {}) => ({
  repo: "o/r", number: n, title: `issue ${n}`, url: `https://github.com/o/r/issues/${n}`,
  labels: ["bounty"], updatedAt: "2026-12-15T10:00:00Z", createdAt: "2026-12-01T00:00:00Z", ...extra,
});

test("discovery queries carry the watermark and every lexicon label", () => {
  const qs = discoveryQueries("2026-12-15T06:00:00.000Z");
  assert.equal(qs.length, LABEL_LEXICON.length);
  assert.ok(qs.every((q) => q.includes("state:open") && q.includes("updated:>2026-12-15T06:00:00Z")));
  assert.ok(qs.some((q) => q.includes('"💎 Bounty"')));
  assert.equal(discoveryQueries(null).every((q) => !q.includes("updated:>")), true, "no watermark means a full first scan");
});

test("mergeScan marks an unseen issue fresh and a moved updatedAt changed", () => {
  const state = emptyState(new Date("2026-12-15T00:00:00Z"));
  const first = mergeScan(state, [issue(1), issue(2)], { source: "s1", now: new Date("2026-12-15T01:00:00Z") });
  assert.equal(first.fresh.length, 2);
  assert.equal(first.changed.length, 0);
  assert.equal(first.state.issues["o/r#1"].firstSeenAt, "2026-12-15T01:00:00.000Z");

  const again = mergeScan(first.state, [issue(1), issue(2, { updatedAt: "2026-12-15T02:00:00Z" })], { source: "s2", now: new Date("2026-12-15T03:00:00Z") });
  assert.equal(again.fresh.length, 0, "nothing is new the second time");
  assert.deepEqual(again.changed.map((c) => c.number), [2], "only the issue whose updatedAt moved is changed");
  assert.equal(again.state.sources.s2.changed, 1);
});

test("a rescan that sees no change costs no fresh rows and keeps firstSeenAt", () => {
  const state = emptyState(new Date("2026-12-15T00:00:00Z"));
  const once = mergeScan(state, [issue(1)], { source: "s", now: new Date("2026-12-15T01:00:00Z") });
  const twice = mergeScan(once.state, [issue(1)], { source: "s", now: new Date("2026-12-15T05:00:00Z") });
  assert.equal(twice.fresh.length + twice.changed.length, 0);
  assert.equal(twice.state.issues["o/r#1"].firstSeenAt, "2026-12-15T01:00:00.000Z");
  assert.equal(twice.state.issues["o/r#1"].lastSeenAt, "2026-12-15T05:00:00.000Z");
});

test("repoPollQuery batches repos into one request and issuesFromPoll maps them back", () => {
  const repos = ["a/b", "c/d"];
  const q = repoPollQuery(repos, { perRepo: 5 });
  assert.ok(q.includes('r0: repository(owner: "a", name: "b")'));
  assert.ok(q.includes('r1: repository(owner: "c", name: "d")'));
  assert.ok(q.includes("first: 5"));
  const data = { r0: { issues: { nodes: [{ number: 7, title: "t", url: "u", createdAt: "c", updatedAt: "up", labels: { nodes: [{ name: "bounty" }] } }] } }, r1: null };
  const out = issuesFromPoll(data, repos);
  assert.equal(out.length, 1);
  assert.deepEqual([out[0].repo, out[0].number, out[0].labels], ["a/b", 7, ["bounty"]]);
});

test("issuesFromSearch reads the REST shape and drops rows with no repo", () => {
  const out = issuesFromSearch([
    { repository_url: "https://api.github.com/repos/o/r", number: 3, title: "x", html_url: "h", created_at: "c", updated_at: "u", labels: [{ name: "bounty" }, "plain"] },
    { repository_url: "", number: 4 },
  ]);
  assert.equal(out.length, 1);
  assert.deepEqual([out[0].repo, out[0].labels], ["o/r", ["bounty", "plain"]]);
});

test("watchRepos ranks the repos with the most issues and respects the cap", () => {
  const state = emptyState();
  state.issues = {
    "a/1#1": { repo: "a/1" }, "a/1#2": { repo: "a/1" }, "b/2#1": { repo: "b/2" }, "c/3#1": { repo: "c/3" },
  };
  assert.deepEqual(watchRepos(state, { maxRepos: 2 }), ["a/1", "b/2"]);
  assert.deepEqual(watchRepos(state, { maxRepos: 2, extra: ["z/9"] }), ["a/1", "b/2"]);
});

test("searchAll pages until a short page and never exceeds maxPages", async () => {
  const pages = [[...Array(100)].map((_, i) => ({ number: i })), [{ number: 200 }]];
  let calls = 0;
  const gh = { searchIssues: async (_q, page) => { calls += 1; return { items: pages[page - 1] || [] }; } };
  const items = await searchAll(gh, "q", { perPage: 100, maxPages: 5 });
  assert.equal(items.length, 101);
  assert.equal(calls, 2);
});

test("scan runs discovery and the repo poll against a stand-in client", async () => {
  const calls = [];
  const gh = {
    searchIssues: async (q, page) => { calls.push(`search:${page}`); return page === 1 ? { items: [{ repository_url: "https://api.github.com/repos/o/r", number: 1, title: "a", html_url: "u", created_at: "c", updated_at: "2026-12-15T10:00:00Z", labels: [{ name: "bounty" }] }] } : { items: [] }; },
    graphql: async (q) => { calls.push("graphql"); assert.ok(q.includes("repository(")); return { r0: { issues: { nodes: [{ number: 2, title: "b", url: "u2", createdAt: "c", updatedAt: "2026-12-15T11:00:00Z", labels: { nodes: [] } }] } } }; },
  };
  const result = await scan({ gh, state: null, now: new Date("2026-12-15T12:00:00Z"), maxRepos: 5 });
  assert.equal(result.fresh.length, 2, "the same issue under six labels dedupes to one, plus the polled issue");
  assert.ok(result.state.lastScanAt);
  assert.ok(calls.filter((c) => c === "graphql").length >= 1);
});
