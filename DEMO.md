# Fair Game: 2-minute demo

The demo shows one command turning 1,533 GitHub bounty issues into two leads worth working on, with a reason for every drop, the time of each stage, and a brief an agent can start from. Then one more command takes the top leads and comes back with a patch whose tests pass.

Every figure below comes from the runs on Dec 15, 2026, saved in `out/latest.json`, `out/attempts/index.json` and `out/speedrun.json`. A take recorded later reads live comments and pull requests, so its numbers can differ. Say the numbers the screen shows, not the ones here.

## Before recording (off camera)

1. Open a terminal in the repo. Set the keys in the shell, never on screen:
   ```
   export GITHUB_TOKEN=...
   export FIREWORKS_API_KEY=...
   ```
2. Warm the repo cache. It expires after a day, and a cold run spends minutes waiting on GitHub's search limit. This step makes no model calls and costs nothing:
   ```
   node src/cli.mjs --sample data/sample-2026-12-15.json --no-model
   ```
3. Run `npm test` and check that all tests pass.
4. Clear the terminal. Use a large font (18 pt or more) and a window about 110 columns wide.
5. Cost: the Dec 15 scout run cost 0.2443 USD and the solver run cost 0.5432 USD. The whole goal so far is 1.5989 USD.

## The exact input

```
node src/cli.mjs --sample data/sample-2026-12-15.json
```

The input is `data/sample-2026-12-15.json`: 1,533 open GitHub issues with a bounty label, from 232 repos, collected from public GitHub search on Dec 15, 2026 at 02:54 UTC.

## Script (about 2:00)

**0:00 to 0:15. The problem.** Show the README's opening lines.
Say: "Bounty issues on GitHub are full of traps for coding agents: projects that never pay, work someone already finished, tasks that need hardware. Fair Game reads them all and keeps only real, open, paid work an agent can do."

**0:15 to 0:45. Run it.** Type the exact input above and press Enter.
Say: "Cheap checks first: does the repo pay, is it live, is it a bounty board. Then crowding: who is already working on it. Then Fireworks, with model auto, judges each survivor as strict JSON."

**0:45 to 1:05. The screen output.** Point at the stage times, the model line and the cost line.
Say: "Every stage is timed. The model judged 32 issues, and all 32 answers passed the JSON check. Fireworks reports the cost: about 24 cents for the whole run."
Dec 15 figures: crowding 393.4 s, model step 14.3 s, near-miss pass 1,307.8 s, briefs 1,570.6 s. 32 of 32 valid, 2 after a retry. 0.2443 USD. If the run is this slow on camera, say why: GitHub's burst limits made the later stages wait, and the budget itself was fine.

**1:05 to 1:30. The dashboard.** Open `out/index.html` in a browser.
Say: "Kept: 2. Dropped: 1,531, each filed under one of four checks: real payer, still open, agent can do it, worth it." Point at the table of drops by check: 1,475, 40, 11 and 5 on Dec 15. Then scroll to near misses: 13 leads failed exactly one check, each with that check and its reason.

**1:30 to 1:50. The solver.** Run:
```
npm run solve -- --lead https://github.com/Scottcjn/Rustchain/issues/179
```
Say: "It clones the repo, installs dependencies with network, then runs every test with network off and no keys in the container. The model writes the fix and the missing tests. This attempt came back green: 6 tests passed in 0.19 s, and the patch is 5 files and 180 insertions."
Dec 15 figures: 118.3 s for the attempt, 0.5432 USD. Open `out/attempts/Scottcjn__Rustchain__179/diff.patch`. Be honest that the green run is the new test file; the repo's own suite was not green before the edit either.

**1:50 to 2:00. The limits.** Show `out/guild-leads.json` with `"dryRun": true`.
Say: "It only reads public data. It never posts, comments or claims, and it treats issue text as data, not instructions. The leads go out in the Clanksmith Guild format as a dry run. Nothing is sent. I review and submit any patch myself."

## If something goes wrong on camera

- **The run pauses on "GitHub rate limit ... waiting":** the cache was cold or GitHub is throttling bursts. Stop, do step 2 of "Before recording", then record again.
- **The model line shows failed answers:** the run still finishes, and those leads stay in the list without a model reason. Record again, or show the saved run: `cp out/model-run-sample-2026-12-15.json out/latest.json && npm run dashboard`.
- **The solver stops with "no test runner found":** that repo's language is not one Fair Game drives (Scala/sbt, for one). Use a lead in Python, Go, Rust or JavaScript, or skip the solver segment and show `out/attempts/index.json` instead.
- **To record with no model cost:** add `--no-model` to the scout. The model step and "agent can do it" drops will not appear, so the kept list will be longer and less accurate. Say so in the voiceover.
