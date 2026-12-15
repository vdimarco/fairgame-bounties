// Running model spend for the "racer" goal, as Fireworks reports it per call.
// Every run adds its cost here, prints the running total, and stops before the cap.

import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname } from "node:path";

export const SPEND_PATH = "out/spend.json";
export const CAP_USD = 10;
export const STOP_AT_USD = 9; // leaves room for the call in flight

export async function readSpend(path = SPEND_PATH) {
  try { return JSON.parse(await readFile(path, "utf8")); } catch { return { capUsd: CAP_USD, totalUsd: 0, runs: [] }; }
}

export async function addSpend(label, costUsd, calls, path = SPEND_PATH) {
  const s = await readSpend(path);
  const cost = Math.round((Number(costUsd) || 0) * 10000) / 10000;
  s.runs.push({ at: new Date().toISOString(), label, calls, costUsd: cost });
  s.totalUsd = Math.round((s.totalUsd + cost) * 10000) / 10000;
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(s, null, 2) + "\n");
  return s.totalUsd;
}

// Throws when the goal's spend so far plus what this run has spent reaches STOP_AT_USD.
export function guard(spentBefore, runCost) {
  const total = spentBefore + runCost;
  if (total >= STOP_AT_USD) {
    const e = new Error(`model spend would pass ${STOP_AT_USD} USD of the ${CAP_USD} USD cap (now ${total.toFixed(4)} USD); stopping to ask`);
    e.code = "SPEND_CAP";
    throw e;
  }
  return total;
}
