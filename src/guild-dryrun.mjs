// Guild dry run on this computer. Feeds out/guild-leads.json to the vendored Clanksmith Guild
// import code (vendor/clanksmith, see SOURCE.md) with an empty job store, and reports which
// leads the Guild would accept or refuse, with its reason. Nothing is sent anywhere:
// fetch is replaced with a function that throws for the length of the run.
// Usage: node src/guild-dryrun.mjs [out/guild-leads.json] [out/guild-dryrun.json]

import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { importLeads, canonicalUrl, escrowPlatform, isBountyMill } from "../vendor/clanksmith/worker/guild/leads.mjs";

export const GUILD_SOURCE_COMMIT = "6af982ef2caa25afcb62b5fc0ad97183e307ce68";

export async function guildDryRun(payload, now = Date.now()) {
  const leads = Array.isArray(payload?.leads) ? payload.leads : [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = () => { throw new Error("guild dry run: network calls are not allowed"); };
  let result;
  try { result = await importLeads([], leads, now); } finally { globalThis.fetch = realFetch; }
  // Every result row carries the Guild's canonical URL. Match them back to the leads in order,
  // so a repeated URL gets its own outcome (accepted first, then "duplicate").
  const queues = new Map();
  const push = (url, row) => { if (!queues.has(url)) queues.set(url, []); queues.get(url).push(row); };
  for (const c of result.created) push(c.url, { accepted: true, reason: "accepted as an open Guild job", id: c.id });
  for (const r of [...result.rejected, ...result.skipped]) push(r.url, { accepted: false, reason: r.reason });
  const jobs = new Map(result.jobs.map((j) => [j.id, j]));
  const rows = leads.map((lead) => {
    const key = canonicalUrl(lead?.url) || String(lead?.url || "");
    const outcome = queues.get(key)?.shift() || { accepted: false, reason: "no outcome reported" };
    const job = outcome.id ? jobs.get(outcome.id) : null;
    return {
      url: lead.url,
      title: lead.title,
      accepted: outcome.accepted,
      reason: outcome.reason,
      payerScore: lead.payerScore,
      platform: lead.platform || "",
      escrow: escrowPlatform(lead) || "",
      bountyMill: isBountyMill(lead),
      ...(job ? { jobId: job.id, testMode: job.testMode, rewardFloor: job.rewardFloor } : {}),
    };
  });
  return {
    ranAt: new Date(now).toISOString(),
    guildSourceCommit: GUILD_SOURCE_COMMIT,
    sent: false,
    counts: { leads: leads.length, accepted: result.created.length, refused: result.rejected.length + result.skipped.length },
    rows,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] || "").href) {
  const inPath = process.argv[2] || "out/guild-leads.json";
  const outPath = process.argv[3] || "out/guild-dryrun.json";
  const payload = JSON.parse(await readFile(inPath, "utf8"));
  if (payload.dryRun !== true) throw new Error(`${inPath} is not marked dryRun: true`);
  const run = await guildDryRun(payload);
  await writeFile(outPath, JSON.stringify(run, null, 2) + "\n");
  console.log(`Guild dry run on ${inPath} with the Guild code at clanksmith ${GUILD_SOURCE_COMMIT.slice(0, 7)}. Nothing was sent.`);
  console.log(`${run.counts.accepted} accepted, ${run.counts.refused} refused, of ${run.counts.leads}.`);
  for (const r of run.rows) console.log(`  ${r.accepted ? "ACCEPT" : "REFUSE"}  ${r.reason.padEnd(24)} payerScore ${r.payerScore}, escrow ${r.escrow || "none"}  ${r.url}`);
  console.log(`Wrote ${outPath}`);
}
