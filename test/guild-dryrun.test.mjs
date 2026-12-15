import { test } from "node:test";
import assert from "node:assert/strict";
import { guildDryRun } from "../src/guild-dryrun.mjs";
import { toGuildLead } from "../src/guild.mjs";

const base = { title: "Fix the parser", kind: "code_bounty", reward: "100 USD posted reward", currency: "USD", payer: "acme/app" };
const NOW = Date.UTC(2026, 11, 15);

test("the Guild refuses a weak payer off escrow and accepts a scored payer", async () => {
  const run = await guildDryRun({ dryRun: true, leads: [
    { ...base, url: "https://github.com/acme/app/issues/1", payerScore: 1, platform: "" },
    { ...base, url: "https://github.com/acme/app/issues/2", title: "Another task", payerScore: 2, platform: "" },
  ] }, NOW);
  assert.deepEqual(run.rows.map((r) => [r.accepted, r.reason]), [[false, "payer score below 2"], [true, "accepted as an open Guild job"]]);
  assert.equal(run.sent, false);
  assert.equal(run.counts.accepted, 1);
  assert.ok(run.rows[1].jobId);
});

test("Algora escrow lifts a weak payer, a bounty list repo is refused, a repeated URL is a duplicate", async () => {
  const run = await guildDryRun({ dryRun: true, leads: [
    { ...base, url: "https://github.com/acme/app/issues/3", payerScore: 1, platform: "algora" },
    { ...base, url: "https://github.com/acme/app/issues/3", title: "Same issue again", payerScore: 3 },
    { ...base, url: "https://github.com/someone/bounties/issues/9", title: "List entry", payerScore: 3 },
    { ...base, url: "https://github.com/acme/app/issues/4", title: "No reward", reward: "", payerScore: 3 },
  ] }, NOW);
  assert.deepEqual(run.rows.map((r) => r.reason), ["accepted as an open Guild job", "duplicate", "bounty mill", "missing reward"]);
});

test("the dry run makes no network call", async () => {
  const before = globalThis.fetch;
  let called = false;
  globalThis.fetch = () => { called = true; throw new Error("no"); };
  try {
    await guildDryRun({ dryRun: true, leads: [toGuildLead({ url: "https://github.com/acme/app/issues/5", title: "t", labels: ["💎 Bounty"], repo: "acme/app", paidCount: 3, reward: { amount: 50, currency: "USD" }, crowd: { attempts: 0, openPrs: 0 } })] }, NOW);
  } finally { globalThis.fetch = before; }
  assert.equal(called, false);
});
