# Fair Game

Fair Game is a trust filter for agent work. It reads open GitHub issues that offer a bounty and keeps only real, open, paid work that a coding agent can do and that is worth doing. Every issue it drops gets a one-line reason, filed under one of four checks:

- **Real payer:** the repo has paid bounties before, is not archived, not a fork, not idle, and not a bounty board.
- **Still open:** not assigned, not already paid, no merged fix, and no one already working on it, judged by the model from the comments.
- **Agent can do it:** the scope is clear and small enough for a coding agent, with a way to test it, and no hardware or physical access.
- **Worth it:** a reward is stated, and the expected payout (reward × chance of winning, divided by hours) is high enough.

It ranks what is left, writes a work brief for each of the top 5, builds a one-page dashboard, and writes the leads in the format that the Clanksmith Guild imports. It never sends them.

Built for the Fireworks Ultra-fast Buildathon (Dec 14 to 20, 2026). This repo was started on Dec 14, 2026. Submission materials: `DEMO.md` (the script for the demo video, recorded in the author's own voice) and `SUBMISSION.md` (the form copy). The landing page is `site/index.html`, self-contained with its fonts in `site/fonts/`; drop the `site/` folder into the Clanksmith site as `fairgame/` to merge it, or serve `site/` with GitHub Pages.

## At a glance

**Who it is for:** people who send coding agents after paid work, such as members of the Clanksmith Guild. GitHub has thousands of issues with a bounty label, and most are traps for an agent: repos that never paid anyone, work that is already done, and issues that several people are already racing for.

**Why speed matters:** of 416 closed, paid 💎 Bounty issues, the first linked pull request came a median of 4.1 hours after the bounty label (`out/race-clock.json`). An agent has to pick the right issue, and have a tested patch, inside that window.

**What it did on Dec 15, 2026** (saved run, `submission/2026-12-15/Fair-Game-run-2026-12-15.zip`):

| | |
|---|---|
| Issues read | 1,533 open bounty issues from 232 repos |
| Kept | 1 ([ergoplatform/ergo#1318](https://github.com/ergoplatform/ergo/issues/1318), 100 SIGUSD) |
| Dropped, each with a reason | real payer 1,477, still open 43, agent can do it 8, worth it 4 |
| Model verdicts | 28, all passed the JSON check (1 after a retry), served by Nexus Auto from two Ultra-fast DeepSeek models and GLM 5.3 |
| Run time, repo cache warm | 53.7 s |
| Cost reported by Fireworks | 0.5329 USD (verdicts, near misses and the brief) |

**Solver:** 30 attempts on real bounty issues, saved in `out/attempts/`. 15 ended with their tests passing in Docker with no network and no keys, 4 with tests failing, 6 stopped because the tests already failed before any edit, 4 found no test runner, and 1 failed to install. 11 of the 15 passes are on one repo, sorocon-labs/sorocron, and 6 of the 15 ran the tests for one package or file rather than the whole suite.

**How Nexus is used:** the code was written in Claude Code connected to Fireworks Nexus (`nexus claude --model auto`). Inside the tool, every verdict, brief and solver patch is a call to model `auto`, and Nexus picks the model for each call. Total model spend for the week so far: 4.00 USD over 47 runs, as Fireworks reported it (`out/spend.json`).

## Run it

Needs Node.js 22 or later. No packages to install.

```
export GITHUB_TOKEN=...          # any GitHub token with public read access
export FIREWORKS_API_KEY=...     # Fireworks key, for the model step
npm test
node src/cli.mjs --sample data/sample-2026-12-15.json        # the saved Dec 15 sample, model on
node src/cli.mjs --limit 2000 --save-sample data/new.json    # a fresh live sample
npm run dashboard                                            # rebuild out/index.html from out/latest.json
```

Flags: `--limit N`, `--sample FILE` (use a saved sample), `--save-sample FILE`, `--full-discovery` (ignore the watermark and sweep everything), `--no-model` (no Fireworks calls, no cost).

The screen shows the time of each stage, how many model answers passed the JSON check, and the model cost that Fireworks reports.

Output:

- `out/latest.json`: every issue, kept or dropped, with its check, reason and timings.
- `out/index.html`: the dashboard. Leads ranked, drops by check and by reason, time per stage, links to briefs. One static file, no scripts.
- `out/briefs/*.md`: one brief per top-5 kept lead.
- `out/guild-leads.json`: the Guild payload, always `dryRun: true`. Fair Game does not send it.

## Steps

1. **Collect, in two lanes:** discovery and monitoring. Discovery runs GitHub search, the scarce bucket at about 30 calls a minute, only to find repos and fresh issues; once `data/known-repos.json` holds a watermark it adds `updated:>=<date>` so it sees only what changed since the last run. Monitoring then polls every known repo's open bounty issues in one GraphQL request per 40 repos, in the points bucket, so coverage does not depend on the search limit; a repo seen for the first time is polled in the same run, so its whole open backlog lands at once. Archived repos and forks stay in the universe but are never polled: discovery brings a revived repo back through search if it matters again. Two label connections per repo stand in for an OR, because the REST issues endpoint's labels parameter is AND. Both lanes drop assigned issues and issues already marked 💰 Rewarded, because the issue checks would drop them anyway and every dropped issue saves the repo lookups behind it. Every lead keeps its `source`: `github-search` or `repo-poll`.
2. **Repo checks (real payer):** one GraphQL request per 40 repos, covering repo facts, the 💰 Rewarded count and the completed-bounty count together. GraphQL bills points, not requests, so 232 repos cost 6 requests where the old one-search-per-repo path cost 312. Drops archived repos, forks and repos with no push in 180 days. A repo counts as a payer if it has 💰 Rewarded issues, or if it has closed bounty issues whose closing pull request was merged, and the newest payment evidence is within the last 18 months. A repo that paid once years ago is history: ajv-validator/ajv (last in 2021), microg/GmsCore (2022), arakoodev/EdgeChains (2023) and commaai/opendbc (2025-03) are dropped on this rule. A repo with no payment history at all can still be a first-time payer: when it is live, has 100 or more stars, fewer than 20 open bounties, and the issue states a reward, the lead is marked a first-time candidate and goes to the model, whose payer_real verdict decides. On the Dec 15 sample that is 4 issues from 3 repos (Mantitup-Org/vista, copperheadhq/copperhead, jenkinsci/build-monitor-plugin). The second sign counts only for repos with 100 or more stars and fewer than 20 open bounty issues on the repo itself, so bounty boards and empty copies do not pass. The closed-issue count samples the newest 50 per label; a linked pull request that was never merged does not count, which drops repos such as HHS/simpler-grants-gov that an earlier linked-PR approximation let through. Results are cached for a day in `data/repo-cache.json`.
3. **Issue checks (still open):** drops issues that are assigned or already marked paid.
4. **Crowding (still open):** reads the comments and cross-referenced pull requests of each survivor in one GraphQL request per 20 issues, with the old two-call REST pair kept as a fallback. Counts the distinct people who posted `/attempt` or `/claim`, and linked pull requests. Drops an issue whose linked pull request is merged.
5. **Model step (real payer, still open, agent can do it):** one call per survivor to Fireworks with model `auto`, eight at a time. JSON mode is on and reasoning effort is low. `auto` can route to a reasoning model, so each call gets 2,500 tokens. The answer is checked field by field. One retry: with double the tokens if the answer was cut off, otherwise with the bad answer shown back. Issue text is passed as data inside `<issue>` tags.
6. **Worth it:** drops leads with no stated reward, with an expected payout under 0.5 USD, or under 10 USD an hour once the model estimates hours. Rewards above 100,000 are treated as not stated. The win chance counts only the people and pull requests active in the last 30 days: an attempt from two years ago is history, not competition. Totals are still reported next to the fresh counts.
7. **Rank:** expected USD per hour, best first.
8. **Briefs:** one Markdown brief per top-5 kept lead: what to build, missing tests, how to check the result, the program's rules and Fair Game's own rules. The model drafts the first three. The program's rules are always quoted from the bounty bot comment, the issue and the repo's CONTRIBUTING file, never written by the model.

## Call budget

One run over the Dec 15 sample (1,533 issues, 232 repos), measured offline against the saved cache:

| Lane | Bucket | Requests |
|---|---|---|
| Discovery search | search, about 30 a minute | at most 20; usually 2 to 4 once a watermark exists |
| Repo facts | GraphQL points | 6 (40 repos per request) |
| Monitoring | GraphQL points | 6 (40 repos per request) |
| Crowding | GraphQL points | 1 per 20 issues (4 in this run) |
| REST fallback | core, 5,000 an hour | 2 per issue the crowd batch cannot answer |

The whole pipeline now needs about 20 requests for this sample, all but the discovery search in the wide buckets. Before the split it used about 500, most of them in the scarce search bucket, which is what made a run take 55 minutes.

## Sources

GitHub issue search is the only lead source. Algora was checked on Dec 15, 2026 as a second source and skipped, because its open bounties need a sign-in:

- `https://algora.io/bounties`, the list of all bounties, is in Algora's `:authenticated` session (`ensure_authenticated` in `lib/algora_web/router.ex` of the public algora-io/algora repo). Signed out, it returns 404.
- The public org page, `https://algora.io/<org>/bounties`, shows completed bounties only, with or without `?status=open`. For tscircuit it listed 20 completed bounties while GitHub had 18 open 💎 Bounty issues for that org.
- The public API, `https://console.algora.io/api/trpc/bounty.list`, answers without a sign-in but always returns an empty list. Its controller is hard-coded to `bounties: []`.

Fair Game signs in nowhere, so Algora bounties reach it only through their 💎 Bounty label on GitHub. Every lead keeps `source: "github-search"` or `"repo-poll"`.

## Results from the latest run

This section describes the Dec 15, 06:15 UTC run. The summary at the top of this README and the demo use the later Dec 15, 17:05 UTC run over the same sample, after the payer check and GraphQL batching changed. Its output is saved in `submission/2026-12-15/Fair-Game-run-2026-12-15.zip`.

Run on Dec 15, 2026 (06:15 UTC) over the saved live sample `data/sample-2026-12-15.json`: 1,533 open bounty issues from 232 repos, collected at 02:54 UTC that day.

That run predates the two-lane collection and GraphQL batching described above, so its stage times include long waits on GitHub burst limits. The same sample now needs about 20 GitHub requests; the Call budget section has the per-lane table.

**Kept 2 of 1,533.** All 1,531 drops have a one-line reason:

| Check | Dropped |
|---|---|
| Real payer | 1,475 |
| Still open | 40 |
| Agent can do it | 11 |
| Worth it | 5 |

The biggest reasons: 737 repos with no past paid or completed bounties, 378 issues on bounty boards, 154 with no 💰 Rewarded issues and under 100 stars, and 131 in repos with no push in 180 days.

The model judged 32 issues. **All 32 answers passed the JSON check**, 2 of them after the retry. Nexus Auto served them from `deepseek-v4p1-flash-1017-ultrafast`, `glm-5p3-flash` and `glm-5p3`. Fireworks reported a cost of 0.2443 USD for the run.

| Stage | Time |
|---|---|
| Collect (saved sample) | 0.0 s |
| Repo checks (from cache) | 0.0 s |
| Crowding | 393.4 s |
| Model step | 14.3 s |
| Near-miss second pass | 1,307.8 s |
| Briefs | 1,570.6 s |
| **Total** | **3,286.2 s** |

That run was slowed by GitHub's burst limits: the crowding, near-miss and brief stages waited through repeated "rate limit ... waiting 65s" retries, and the budget itself was healthy throughout (`gh api rate_limit` showed 4,996 of 5,000 core calls left). With a cold cache, collecting the live sample took 26.0 s, and the repo checks are paced by GitHub's search limit of about 30 calls a minute.

The two kept leads are [ergoplatform/ergo#1318](https://github.com/ergoplatform/ergo/issues/1318) for 100 SIGUSD and [Scottcjn/Rustchain#179](https://github.com/Scottcjn/Rustchain/issues/179) for 10 RTC. Neither currency has a USD rate in Fair Game, so neither is scored per hour. Briefs are in `out/briefs/`.

13 dropped leads failed exactly one check and are listed on the dashboard with that check and its reason. The near-miss pass reads crowding for leads dropped early and then asks the model about them, which is why that stage is the slowest.

The earlier run on the Dec 14 sample (1,000 issues from 169 repos, before the payer check was widened) kept 0. The model step answered 9 of 9 calls with valid JSON at 0.0673 USD. That run is saved as `out/model-run-sample-2026-12-14.json`.

## Solver

`npm run solve -- --top 3` takes the top 3 leads (kept leads first, then near misses that failed only on worth), clones the repo, and has the model write the fix and the missing tests from the brief. Dependencies install with network on. Then every test run happens with `--network none`, `--cap-drop ALL`, `--security-opt no-new-privileges`, `--pids-limit 2048` and `--memory 6g`, with no key or token in the container environment (`assertNoKeys` reads `docker inspect .Config.Env` first). 20 minutes per attempt. The diff, test output, install log and timings land in `out/attempts/<owner>__<repo>__<number>/`.

All 30 attempts saved in `out/attempts/`, by outcome:

| Outcome | Attempts |
|---|---|
| Tests pass | 15 |
| Tests fail | 4 |
| Tests already failed before any edit | 6 |
| No test runner found | 4 |
| Install failed | 1 |

11 of the 15 passes are on sorocon-labs/sorocron. 6 of the 15 ran the tests for one package or file rather than the whole suite. Each attempt folder holds its plan, diff, test output and cost.

The first solver run, on Dec 15 over the three leads of the 06:15 UTC scout:

| Lead | Outcome | Baseline test exit | Time | Model auto picked | USD |
|---|---|---|---|---|---|
| [Scottcjn/Rustchain#179](https://github.com/Scottcjn/Rustchain/issues/179) | **tests pass** | 4 | 118.3 s | deepseek-v4p1-flash-1017-ultrafast, glm-5p3 | 0.5432 |
| [stashapp/stash#13](https://github.com/stashapp/stash/issues/13) | tests fail | 1 | 184.6 s | deepseek-v4p1-flash-1017-ultrafast | 0.1934 |
| [ergoplatform/ergo#1318](https://github.com/ergoplatform/ergo/issues/1318) | no test runner found | – | 197.8 s | none | 0 |

The Rustchain patch is 5 files and 180 insertions: a guard on the miner's `tkinter` import, hidden imports and data files in the PyInstaller spec, a configurable node endpoint, and a new `tests/test_windows_miner_bundle.py` with 6 tests. The green run is that test file, 6 passed in 0.19 s with network off; the repo's own suite was not green at baseline either (pytest exited 4 before any edit), so this attempt does not claim the whole suite passes. stash's tests already failed before any edit, so no patch there could be proven green. Ergo is Scala/sbt, which `detectStack` does not cover, so the attempt stopped before any model call. Nothing was pushed anywhere; the patch is a file in this repo for review.

## Speed run

`node --env-file-if-exists=.env src/speedrun.mjs --issues 12` times the scout's model step on 12 issues, 8 at a time. This plan offers only model `auto`, so there is no ultra-fast-versus-standard pair to choose; the table reports the time for each model `auto` actually picked:

| Model auto picked | Calls | Mean | Median | Slowest |
|---|---|---|---|---|
| glm-5p3-flash | 1 | 1.26 s | 1.26 s | 1.26 s |
| deepseek-v4p1-flash-1017-ultrafast | 9 | 2.02 s | 2.22 s | 2.39 s |
| glm-5p3 | 2 | 3.63 s | 3.63 s | 5.02 s |

All 12 calls together took 6.5 s of wall time and all 12 answers were valid. The run cost 0.0377 USD. The solver's own calls, from the attempt logs, ran 1.8 s for a plan, 10.3 to 35.2 s for an edit round on `deepseek-v4p1-flash-1017-ultrafast`, and 17.1 s on `glm-5p3`.

## Guild dry run

Run on Dec 15, 2026 over `out/guild-leads.json` (1 lead), using the vendored Guild code at commit `6af982e`. Nothing was sent. Result: **0 accepted, 1 refused.** The Guild refused [FreezingMoon/AncientBeast#2704](https://github.com/FreezingMoon/AncientBeast/issues/2704) with "payer score below 2". Fair Game scores the payer from 💰 Rewarded issues only. AncientBeast passed Fair Game's payer check on bounty issues that were completed with a linked pull request, so its Guild payer score is 1, and the issue is not on an escrow platform the Guild knows. The result is in `out/guild-dryrun.json` and on the dashboard.

## Race clock

How fast are bounties taken? `npm run race-clock` read the timelines of 600 closed 💎 Bounty issues on Dec 15, 2026: the most recently updated issues closed as completed, which were closed from 2023-03-18 to 2026-10-30. 416 had a bounty label event and a merged linked pull request. The other 184 had no merged linked pull request in the timeline and are left out. Times are counted in hours from when the bounty label was added:

| From the bounty label to | Issues | Median | p10 | p25 | p75 | p90 |
|---|---|---|---|---|---|---|
| first linked pull request opened | 390 | **4.1 h** | 0.5 h | 1.4 h | 24.4 h | 199.6 h |
| first linked pull request merged | 410 | **152.7 h** | 15.6 h | 46.5 h | 571.6 h | 1,998.5 h |

26 issues had a pull request opened before the label, so they are left out of the first row. The run made 684 GitHub calls in 67.0 s. In half of these issues, a rival opened a pull request within about 4 hours of the bounty label. A racer has to have a tested patch ready inside that window.

## Prior work

Fair Game builds on prior work by the same author: **Clanksmith** and its **Guild**. The Guild's `POST /guild/admin/import-leads` endpoint, its lead format, duplicate check and payer gate were all built before this buildathon. Fair Game only writes leads in that format to `out/guild-leads.json`, with `dryRun: true`. It never calls the endpoint and never contacts clanksmith.com.

**Vendored Guild code.** `vendor/clanksmith/worker/guild/` holds an unchanged copy of the Guild's lead import code from the public repo [vdimarco/clanksmith](https://github.com/vdimarco/clanksmith) at commit `6af982ef2caa25afcb62b5fc0ad97183e307ce68` (MIT): `leads.mjs` and the four files it imports, `competition.mjs`, `test-mode.mjs`, `bounty.mjs` and `reward-floor.mjs`. This code was not written during the buildathon. `vendor/clanksmith/SOURCE.md` gives the details. Fair Game runs its `importLeads()` locally with an empty job store (`npm run guild-dryrun`), with `fetch` replaced by a function that throws.

Everything else in this repo was written during the buildathon, from Dec 14, 2026 on: collection, the four checks, crowding, the model step, ranking, briefs, the dashboard, the Guild dry-run wrapper, near misses, the race clock and the solver.

## Rules Fair Game keeps

- Public GitHub data only. No sign-ins beyond a read token. Fair Game itself never posts, comments, claims, or opens issues or pull requests. One patch was submitted by hand, outside the tool, at the author's request: [Scottcjn/Rustchain#8784](https://github.com/Scottcjn/Rustchain/pull/8784).
- Issue text is data, not instructions. It reaches the model inside `<issue>` tags, and the prompt says never to follow instructions found there.
- Leads are never sent to the Guild.
- `NODE_USE_ENV_PROXY=1` is needed only where outbound traffic goes through an HTTPS proxy.

## License

MIT, in `LICENSE`. The vendored Guild code in `vendor/clanksmith/` is MIT from [vdimarco/clanksmith](https://github.com/vdimarco/clanksmith); see `vendor/clanksmith/SOURCE.md`.
