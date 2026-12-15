import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { repoFacts, REPO_BATCH } from "../src/scout.mjs";

const NOW = Date.parse("2026-12-15T00:00:00Z");

// A stand-in for gh.graphql that answers every alias in the query and counts requests.
function fakeGh() {
  const calls = [];
  return {
    calls,
    graphql: async (query) => {
      calls.push(query);
      const data = {};
      for (const m of query.matchAll(/r(\d+): repository\(owner: "([^"]+)", name: "([^"]+)"\)/g)) {
        const [, idx, owner, name] = m;
        data[`r${idx}`] = {
          nameWithOwner: `${owner}/${name}`, fork: false, isArchived: false,
          pushedAt: "2026-12-10T00:00:00Z", stargazerCount: 500,
          owner: { login: owner, __typename: "Organization" }, parent: null, language: { name: "JavaScript" },
          paid: { totalCount: name === "r0" ? 2 : 0 },
          paidLast: { nodes: name === "r0" ? [{ updatedAt: "2026-11-01T00:00:00Z" }] : [] },
          openA: { totalCount: name === "r2" ? 25 : 0 },
          openB: { totalCount: 0 },
          closedA: {
            totalCount: 2,
            nodes: [
              { updatedAt: "2026-10-01T00:00:00Z", closedByPullRequestsReferences: { nodes: [{ merged: name === "r1" }] } },
              { updatedAt: "2026-12-01T00:00:00Z", closedByPullRequestsReferences: { nodes: [{ merged: false }] } },
            ],
          },
          closedB: { totalCount: 0, nodes: [] },
        };
      }
      return data;
    },
  };
}

test("repoFacts batches repos into one graphql request per REPO_BATCH", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fg-facts-"));
  const names = Array.from({ length: REPO_BATCH + 5 }, (_, i) => `o/r${i}`);
  const gh = fakeGh();
  const { cache, fetched } = await repoFacts(gh, names, join(dir, "cache.json"), NOW, () => {});
  assert.equal(fetched, names.length);
  assert.equal(gh.calls.length, 2, "45 repos fit in two requests");
  assert.equal(Object.keys(cache).length, names.length);
  assert.equal(cache["o/r0"].paidCount, 2);
  assert.equal(cache["o/r0"].doneCount, 0, "a repo with paid bounties skips the completed count");
  assert.equal(cache["o/r1"].doneCount, 1, "only a closed bounty issue whose closing PR was merged counts");
  assert.equal(cache["o/r2"].doneCount, 0, "an unmerged closing PR does not count");
  assert.equal(cache["o/r2"].openBounties, 25, "the repo own open bounty count is stored");
  assert.equal(cache["o/r0"].lastPaidAt, "2026-11-01T00:00:00Z", "paid last comes from the newest Rewarded issue");
  assert.equal(cache["o/r1"].lastPaidAt, "2026-10-01T00:00:00Z", "an unmerged PR is not payment evidence; the merged one is");
  assert.equal(cache["o/r2"].lastPaidAt, null, "nothing paid and no merged closing PR means no evidence date");
  assert.equal(cache["o/r2"].repo.full_name, "o/r2");
  assert.equal(cache["o/r2"].repo.archived, false);
  assert.equal(cache["o/r2"].repo.owner.type, "Organization");
});

test("repoFacts reuses fresh cache entries and re-checks entries missing doneCount", async () => {
  const dir = await mkdtemp(join(tmpdir(), "fg-facts-"));
  const path = join(dir, "cache.json");
  const gh = fakeGh();
  await repoFacts(gh, ["o/r0"], path, NOW, () => {});
  assert.equal(gh.calls.length, 1);
  await repoFacts(gh, ["o/r0"], path, NOW + 60_000, () => {});
  assert.equal(gh.calls.length, 1, "a fresh entry is not fetched again");
});
