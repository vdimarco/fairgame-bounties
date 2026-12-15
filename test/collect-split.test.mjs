import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { discover, monitor, EXCLUDED_REPOS } from "../src/scout.mjs";
import { runScout } from "../src/scout.mjs";

const NOW = Date.parse("2026-12-15T12:00:00Z");

function searchIssue(n) {
  return {
    html_url: `https://github.com/o/r/issues/${n}`,
    repository_url: "https://api.github.com/repos/o/r",
    number: n, title: `fix ${n} $100`, body: "",
    labels: [{ name: "bounty" }], state: "open", assignees: [], comments: 0,
    updated_at: "2026-12-15T00:00:00Z", created_at: "2026-12-01T00:00:00Z",
  };
}

test("discover narrows the queries to the watermark and reports the repos found", async () => {
  const seen = [];
  const gh = { searchIssues: async (query) => { seen.push(query); return { items: [searchIssue(1)], total_count: 1 }; } };
  const { issues, repos } = await discover(gh, { limit: 50, since: "2026-12-14" });
  assert.equal(issues.length, 1);
  assert.equal(issues[0].source, "github-search");
  assert.deepEqual(repos, ["o/r"]);
  assert.ok(seen.every((q) => q.includes("updated:>=2026-12-14")), "every query carries the watermark");
  const bare = await discover(gh, { limit: 50, since: null });
  assert.equal(bare.issues.length, 1);
  assert.ok(seen.at(-1).includes("updated:>") === false, "no watermark without a saved date");
});

test("monitor polls known repos through graphql, dedupes the two labels, skips assigned and paid", async () => {
  const bit = (over = {}) => ({
    number: 1, title: "t $50", body: "b", url: "https://github.com/o/r/issues/1", state: "OPEN",
    updatedAt: "2026-12-15T00:00:00Z", createdAt: "2026-12-01T00:00:00Z",
    repository: { nameWithOwner: "o/r" },
    assignees: { nodes: [] }, labels: { nodes: [{ name: "bounty" }] }, comments: { totalCount: 0 },
    ...over,
  });
  const queries = [];
  const gh = {
    graphql: async (query) => {
      queries.push(query);
      return {
        m0: {
          a: { nodes: [bit(), bit({ assignees: { nodes: [{ login: "ann" }] }, url: "https://github.com/o/r/issues/2", number: 2 }), bit({ labels: { nodes: [{ name: "💰 Rewarded" }] }, url: "https://github.com/o/r/issues/3", number: 3 })] },
          b: { nodes: [bit({ labels: { nodes: [{ name: "bounty" }, { name: "💎 Bounty" }] } })] },
        },
      };
    },
  };
  const issues = await monitor(gh, ["o/r", "gone/r", "limitlessprojects/Go-Hybrid"]);
  assert.equal(queries.length, 1, "one request for the batch");
  assert.ok(queries[0].includes("fragment IssueBits on Issue"));
  assert.equal(issues.length, 1, "assigned, paid and cross-label duplicates are gone");
  assert.equal(issues[0].source, "repo-poll");
  assert.equal(issues[0].state, "open");
  assert.equal(issues[0].repo, "o/r");
  assert.ok(EXCLUDED_REPOS.has("limitlessprojects/Go-Hybrid"));
});

function ghForRun(searchItems, polled) {
  return {
    searchIssues: async () => ({ items: searchItems, total_count: searchItems.length }),
    graphql: async (query) => {
      const data = {};
      for (const m of query.matchAll(/r(\d+): repository\(owner: "([^"]+)", name: "([^"]+)"\)/g)) {
        data[`r${m[1]}`] = {
          nameWithOwner: `${m[2]}/${m[3]}`, isFork: false, isArchived: false,
          pushedAt: "2026-12-10T00:00:00Z", stargazerCount: 500,
          owner: { login: m[2], __typename: "Organization" }, parent: null, primaryLanguage: { name: "JavaScript" },
          paid: { totalCount: 3 },
          closedA: { totalCount: 0, nodes: [] }, closedB: { totalCount: 0, nodes: [] },
        };
      }
      for (const m of query.matchAll(/m(\d+): repository\(owner: "([^"]+)", name: "([^"]+)"\)/g)) {
        data[`m${m[1]}`] = { a: { nodes: polled }, b: { nodes: [] } };
      }
      return data;
    },
    comments: async () => [], timeline: async () => [], calls: () => 0,
  };
}

test("runScout merges discovery with repo polls and saves the universe for the next run", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fg-split-"));
  const universePath = join(dir, "known-repos.json");
  const gh = ghForRun([searchIssue(1)], [
    { number: 2, title: "polled $200", body: "", url: "https://github.com/o/r/issues/2", state: "OPEN", updatedAt: "2026-12-15T01:00:00Z", createdAt: "2026-12-01T00:00:00Z", repository: { nameWithOwner: "o/r" }, assignees: { nodes: [] }, labels: { nodes: [{ name: "bounty" }] }, comments: { totalCount: 0 } },
  ]);
  const run = await runScout({ gh, ranker: null, limit: 100, cachePath: join(dir, "cache.json"), outDir: dir, briefTop: 0, nearMissPass: 0, log: () => {}, now: NOW });
  assert.equal(run.counts.collected, 1, "first run: the universe is empty, so discovery only");
  const universe = JSON.parse(await readFile(universePath, "utf8"));
  assert.deepEqual(universe.repos, ["o/r"]);
  assert.ok(universe.discoveredAt, "watermark saved");
});

test("a second run reuses the universe and re-finds polled issues without search", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fg-split-"));
  const universePath = join(dir, "known-repos.json");
  const gh = ghForRun([searchIssue(1)], [
    { number: 2, title: "polled $200", body: "", url: "https://github.com/o/r/issues/2", state: "OPEN", updatedAt: "2026-12-15T01:00:00Z", createdAt: "2026-12-01T00:00:00Z", repository: { nameWithOwner: "o/r" }, assignees: { nodes: [] }, labels: { nodes: [{ name: "bounty" }] }, comments: { totalCount: 0 } },
  ]);
  for (const pass of [1, 2]) {
    const run = await runScout({ gh, ranker: null, limit: 100, cachePath: join(dir, "cache.json"), outDir: dir, briefTop: 0, nearMissPass: 0, log: () => {}, now: NOW + pass * 60_000 });
    assert.equal(run.counts.collected, pass === 1 ? 1 : 2, `pass ${pass}: polled issues join on the second run`);
  }
  const universe = JSON.parse(await readFile(universePath, "utf8"));
  assert.equal(universe.repos.length, 1, "no duplicate repos in the universe");
});
