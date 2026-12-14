// Turns kept leads into the lead format that Clanksmith Guild's POST /guild/admin/import-leads takes.
// Fair Game only writes the payload in this version. It does not send it.

import { payerScore } from "./checks.mjs";

export function toGuildLead(lead) {
  const reward = lead.reward;
  return {
    url: lead.url,
    title: lead.title.slice(0, 160),
    kind: "code_bounty",
    reward: reward ? `${reward.amount} ${reward.currency} posted reward` : "",
    currency: reward?.currency || "",
    payer: lead.repo,
    payerScore: payerScore(lead.paidCount || 0),
    platform: lead.labels.includes("💎 Bounty") ? "algora" : "",
    notes: [lead.verdict?.reason, `crowd: ${lead.crowd.attempts} attempts, ${lead.crowd.openPrs} open PRs`].filter(Boolean).join(" | ").slice(0, 400),
  };
}

export function guildPayload(keptLeads) {
  return {
    dryRun: true,
    leads: keptLeads.filter((l) => l.reward).slice(0, 100).map(toGuildLead),
  };
}
