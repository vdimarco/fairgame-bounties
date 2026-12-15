# Fair Game: 2-minute demo

The demo shows one command turning 1,533 GitHub bounty issues into one lead worth working on, with a reason for every drop, the time of each stage, and a brief an agent can start from.

Every figure below comes from the run on Dec 15, 2026 (03:22 UTC), saved as `out/model-run-sample-2026-12-15.json`. A take recorded later reads live comments and pull requests, so its numbers can differ. Say the numbers the screen shows, not the ones here.

## Before recording (off camera)

1. Open a terminal in the repo. Set the keys in the shell, never on screen:
   ```
   export GITHUB_TOKEN=...
   export FIREWORKS_API_KEY=...
   ```
2. Warm the repo cache. It expires after a day, and a cold run spends about 6 minutes on GitHub's search limit (98.7 s plus 249.5 s on Dec 15). This run makes no model calls and costs nothing:
   ```
   node src/cli.mjs --sample data/sample-2026-12-15.json --no-model
   ```
3. Run `npm test` and check that all tests pass.
4. Clear the terminal. Use a large font (18 pt or more) and a window about 110 columns wide.
5. Cost: each take of step 2 below makes about 35 Fireworks calls. The Dec 15 run cost 0.2994 USD.

## The exact input

```
node src/cli.mjs --sample data/sample-2026-12-15.json
```

The input is `data/sample-2026-12-15.json`: 1,533 open GitHub issues with a bounty label, from 232 repos, collected from public GitHub search on Dec 15, 2026 at 02:54 UTC.

## Script (about 2:00)

**0:00 to 0:15. The problem.** Show the README's opening lines.
Say: "Bounty issues on GitHub are full of traps for coding agents: projects that never pay, work someone already finished, tasks that need hardware. Fair Game reads them all and keeps only real, open, paid work an agent can do."

**0:15 to 0:45. Run it.** Type the exact input above and press Enter.
Say: "This is 1,533 open bounty issues from 232 repos. Cheap checks first: does the repo pay, is it live, is it a bounty board. Then crowding: who is already working on it. Then Fireworks, with model auto, judges each survivor as strict JSON." The Dec 15 run took 21.8 s.

**0:45 to 1:05. The screen output.** Point at the stage times, the model line and the cost line.
Say: "Every stage is timed. The model judged 31 issues, and all 31 answers passed the JSON check. Fireworks reports the cost: about 30 cents for the whole run."
Dec 15 figures: crowding 4.1 s, model step 15.2 s, briefs 2.5 s. 31 of 31 valid, 3 after a retry. 0.2994 USD.

**1:05 to 1:30. The dashboard.** Open `out/index.html` in a browser.
Say: "Kept: 1. Dropped: 1,532, each filed under one of four checks: real payer, still open, agent can do it, worth it." Point at the table of drops by check: 1,477, 40, 9 and 6 on Dec 15. Open the "agent can do it" list and read one reason aloud, for example the comma.ai car port that "needs vehicle/harness validation".

**1:30 to 1:50. The brief.** Click the "brief" link for FreezingMoon/AncientBeast#2704, "Undo Move mechanic", 222 XTR.
Say: "For each lead it keeps, Fair Game writes a brief: what to build, the tests that are missing, how to check the result, and the program's own rules, quoted from the source and never invented."

**1:50 to 2:00. The limits.** Show `out/guild-leads.json` with `"dryRun": true`.
Say: "It only reads public data. It never posts, comments or claims, and it treats issue text as data, not instructions. The leads go out in the Clanksmith Guild format as a dry run. Nothing is sent."

## If something goes wrong on camera

- **The run pauses on "GitHub rate limit ... waiting":** the cache was cold. Stop, do step 2 of "Before recording", then record again.
- **The model line shows failed answers:** the run still finishes, and those leads stay in the list without a model reason. Record again, or show the saved Dec 15 run: `cp out/model-run-sample-2026-12-15.json out/latest.json && npm run dashboard`.
- **To record with no model cost:** add `--no-model`. The model step and "agent can do it" drops will not appear, so the kept list will be longer and less accurate. Say so in the voiceover.
