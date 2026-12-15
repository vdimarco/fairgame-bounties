import { test } from "node:test";
import assert from "node:assert/strict";
import { readCrowdAll, crowdFromGql, CROWD_BATCH } from "../src/scout.mjs";

function issueNode({ attempts = 0, claims = 0, openPrs = 0, mergedPrs = 0, botBody = null } = {}) {
  const comments = [];
  for (let i = 0; i < attempts; i += 1) comments.push({ author: { login: `a${i}`, __typename: "User" }, body: "/attempt" });
  for (let i = 0; i < claims; i += 1) comments.push({ author: { login: `c${i}`, __typename: "User" }, body: "/claim" });
  if (botBody) comments.push({ author: { login: "algora-bot", __typename: "Bot" }, body: botBody });
  const timelineItems = [];
  for (let i = 0; i < openPrs; i += 1) timelineItems.push({ source: { url: `https://github.com/o/r/pull/${i}`, state: "OPEN", mergedAt: null } });
  for (let i = 0; i < mergedPrs; i += 1) timelineItems.push({ source: { url: `https://github.com/o/r/pull/m${i}`, state: "MERGED", mergedAt: "2026-12-01T00:00:00Z" } });
  return { comments: { nodes: comments }, timelineItems: { nodes: timelineItems } };
}

test("crowdFromGql maps comments and cross-referenced pull requests to the REST shapes", () => {
  const node = issueNode({ attempts: 2, claims: 1, openPrs: 1, mergedPrs: 1, botBody: "Reward: $75" });
  node.timelineItems.nodes.push({ source: null }, { source: null });
  node.comments.nodes.push({ author: null, body: "ghost" });
  const { comments, timeline } = crowdFromGql(node);
  assert.equal(comments.length, 5, "three people, the bot and a null author");
  assert.equal(comments.at(-1).user.type, "");
  assert.equal(timeline.length, 2, "an issue cross-reference and a null source are left out");
  assert.equal(timeline[0].source.issue.pull_request.merged_at, null);
  assert.ok(timeline[1].source.issue.pull_request.merged_at);
});

test("readCrowdAll answers a batch in one graphql request and counts the crowd", async () => {
  const leads = Array.from({ length: CROWD_BATCH + 5 }, (_, i) => ({ repo: "o/r", number: i + 1, reward: null, crowdKnown: null }));
  const calls = [];
  const gh = {
    graphql: async (query) => {
      calls.push(query);
      const data = {};
      for (const m of query.matchAll(/c(\d+): repository\(owner: "([^"]+)", name: "([^"]+)"\)/g)) {
        data[`c${m[1]}`] = { issue: issueNode({ attempts: 2, claims: 1, openPrs: 1, mergedPrs: 0, botBody: "Reward: $75 USD" }) };
      }
      return data;
    },
    comments: async () => { throw new Error("REST should not be used"); },
    timeline: async () => { throw new Error("REST should not be used"); },
  };
  await readCrowdAll(gh, leads);
  assert.equal(calls.length, 2, "25 issues fit in two requests");
  const first = leads[0];
  assert.equal(first.crowdKnown, true);
  assert.deepEqual(first.crowd, { attempts: 2, claims: 1, openPrs: 1, mergedPrs: 0, recent: { attempts: 2, claims: 1, openPrs: 1 } });
  assert.equal(first.reward.amount, 75);
  assert.equal(first.botComments.length, 1);
  assert.equal(first.comments.length, 3);
});

test("readCrowdAll falls back to the REST pair when the batch fails", async () => {
  const leads = [{ repo: "o/r", number: 7, reward: null, crowdKnown: null }];
  const gh = {
    graphql: async () => { throw new Error("graphql down"); },
    comments: async () => [{ user: { login: "x", type: "User" }, body: "/attempt" }],
    timeline: async () => [{ event: "cross-referenced", source: { issue: { html_url: "u", state: "open", pull_request: { merged_at: null } } } }],
  };
  await readCrowdAll(gh, leads);
  assert.equal(leads[0].crowdKnown, true);
  assert.deepEqual(leads[0].crowd, { attempts: 1, claims: 0, openPrs: 1, mergedPrs: 0, recent: { attempts: 1, claims: 0, openPrs: 1 } });
});

test("readCrowdAll leaves the crowd unknown when both paths fail", async () => {
  const leads = [{ repo: "o/r", number: 8, reward: null, crowdKnown: null }];
  const gh = { graphql: async () => null, comments: async () => null, timeline: async () => null };
  await readCrowdAll(gh, leads);
  assert.equal(leads[0].crowdKnown, false);
});
