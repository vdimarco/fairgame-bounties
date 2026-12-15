// Near misses: leads that failed exactly one of the four checks, with that check and its reason.
// The main pipeline stops at the first failed check, so a lead dropped early has its other checks
// run in a second pass (crowding and the model step) before it can count as a near miss.
// A lead counts only when all four checks are known for it.

import { CHECKS, USD_RATE, checkWorth, winChance, worthPerHour, oneLine } from "./checks.mjs";

// Every failed check for one lead. known is false while crowding or the model verdict is missing.
export function failedChecks(lead) {
  const fails = [];
  const v = lead.verdict || null;
  const payer = [lead.repoFail, v?.payer_real === "no" ? v.reason : null].filter(Boolean);
  if (payer.length) fails.push({ check: CHECKS.payer, reason: oneLine(payer[0]), cause: lead.repoFail ? "repo facts" : "model" });
  const crowdFail = lead.crowd?.mergedPrs > 0 ? "a linked pull request is already merged" : null;
  const open = [lead.issueFail, crowdFail, v?.still_open === "no" ? v.reason : null].filter(Boolean);
  if (open.length) fails.push({ check: CHECKS.open, reason: oneLine(open[0]), cause: lead.issueFail ? "issue facts" : crowdFail ? "crowding" : "model" });
  if (v?.agent_can_do === "no") fails.push({ check: CHECKS.agent, reason: oneLine(v.reason), cause: "model" });
  const w = checkWorth(lead.reward, lead.crowd || {}, v?.effort_hours || null);
  if (!w.ok) {
    const crowded = lead.reward && winChance(lead.crowd || {}) < 1;
    fails.push({ check: CHECKS.worth, reason: oneLine(w.reason), cause: !lead.reward ? "no reward" : crowded ? "crowding" : "worth" });
  }
  const known = lead.crowdKnown === true && Boolean(v);
  return { known, fails };
}

// Expected value for sorting: USD per hour when priced and hours are known, else expected USD.
// Unpriced currencies and missing rewards sort last.
export function nearMissValue(lead) {
  const rate = USD_RATE[lead.reward?.currency || ""];
  if (!lead.reward || rate == null) return { rank: 0, expectedUsd: null, perHour: null };
  const expectedUsd = Math.round(lead.reward.amount * rate * winChance(lead.crowd || {}) * 100) / 100;
  const perHour = worthPerHour(lead.reward, lead.crowd || {}, lead.verdict?.effort_hours || null);
  return { rank: 1, expectedUsd, perHour };
}

export function nearMisses(leads, top = 10) {
  const rows = [];
  for (const l of leads) {
    const { known, fails } = failedChecks(l);
    if (!known || fails.length !== 1) continue;
    const value = nearMissValue(l);
    rows.push({
      url: l.url, repo: l.repo, number: l.number, title: l.title, source: l.source,
      reward: l.reward || null, crowd: l.crowd, winChance: Math.round(winChance(l.crowd || {}) * 100) / 100,
      effortHours: l.verdict?.effort_hours ?? null, verdictReason: l.verdict?.reason || "",
      check: fails[0].check, reason: fails[0].reason, cause: fails[0].cause,
      expectedUsd: value.expectedUsd, worthPerHour: value.perHour, _rank: value.rank,
    });
  }
  rows.sort((a, b) => b._rank - a._rank
    || (b.worthPerHour ?? -1) - (a.worthPerHour ?? -1)
    || (b.expectedUsd ?? -1) - (a.expectedUsd ?? -1)
    || (b.reward?.amount || 0) - (a.reward?.amount || 0));
  // top: the best 10, for the dashboard. all: up to 50, so the solver can find every near miss
  // that failed only on worth, even when it is not in the top 10.
  return { count: rows.length, top: rows.slice(0, top).map(({ _rank, ...r }) => r), all: rows.slice(0, 50).map(({ _rank, ...r }) => r) };
}

// Which dropped leads still need a second pass: their checks are not all known yet, and at most one
// of the checks known so far has failed. Priced rewards first, biggest first, then the rest.
export function secondPassCandidates(leads, limit = 40) {
  return leads
    .filter((l) => l.dropped && l.repoFound !== false)
    .filter((l) => { const r = failedChecks(l); return !r.known && r.fails.length <= 1; })
    .sort((a, b) => nearMissValue(b).rank - nearMissValue(a).rank || (b.reward?.amount || 0) - (a.reward?.amount || 0))
    .slice(0, limit);
}
