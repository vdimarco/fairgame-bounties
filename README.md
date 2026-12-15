# Fair Game

Fair Game is a trust filter for agent work. It reads open GitHub issues that offer a bounty and keeps only real, open, paid work that a coding agent can do and that is worth doing. Every issue it drops gets a one-line reason, filed under one of four checks:

- **Real payer:** the repo has paid bounties before, is not archived, not a fork, not idle, and not a bounty board.
- **Still open:** not assigned, not already paid, no merged fix, and no one already working on it, judged by the model from the comments.
- **Agent can do it:** the scope is clear and small enough for a coding agent, with a way to test it, and no hardware or physical access.
- **Worth it:** a reward is stated, and the expected payout (reward × chance of winning, divided by hours) is high enough.

It ranks what is left, writes a work brief for each of the top 5, builds a one-page dashboard, and writes the leads in the format that the Clanksmith Guild imports. It never sends them.

Built for the Fireworks Ultra-fast Buildathon (Dec 14 to 20, 2026). This repo was started on Dec 14, 2026.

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

Flags: `--limit N`, `--sample FILE` (use a saved sample), `--save-sample FILE`, `--no-model` (no Fireworks calls, no cost).

The screen shows the time of each stage, how many model answers passed the JSON check, and the model cost that Fireworks reports.

Output:

- `out/latest.json`: every issue, kept or dropped, with its check, reason and timings.
- `out/index.html`: the dashboard. Leads ranked, drops by check and by reason, time per stage, links to briefs. One static file, no scripts.
- `out/briefs/*.md`: one brief per top-5 kept lead.
- `out/guild-leads.json`: the Guild payload, always `dryRun: true`. Fair Game does not send it.

## Steps

1. **Collect:** GitHub search for open issues with Algora's 💎 Bounty label, then the plain `bounty` label. The query drops assigned issues and issues already marked 💰 Rewarded, because the issue checks would drop them anyway and every dropped issue saves the repo lookups behind it.
2. **Repo checks (real payer):** one GraphQL request per 40 repos, covering repo facts, the 💰 Rewarded count and the completed-bounty count together. GraphQL bills points, not requests, so 232 repos cost 6 requests where the old one-search-per-repo path cost 312. Drops archived repos, forks and repos with no push in 180 days. A repo counts as a payer if it has 💰 Rewarded issues, or if it has bounty issues closed with a linked pull request. The second sign counts only for repos with 100 or more stars and fewer than 20 open bounties in the sample, so bounty boards and empty copies do not pass. It is an approximation: the newest 50 closed bounty issues per label are checked for a linked pull request, because GraphQL connections cannot filter by one. Results are cached for a day in `data/repo-cache.json`.
3. **Issue checks (still open):** drops issues that are assigned or already marked paid.
4. **Crowding (still open):** reads the comments and timeline of each survivor, eight issues at a time. Counts the distinct people who posted `/attempt` or `/claim`, and linked pull requests. Drops an issue whose linked pull request is merged.
5. **Model step (real payer, still open, agent can do it):** one call per survivor to Fireworks with model `auto`, eight at a time. JSON mode is on and reasoning effort is low. `auto` can route to a reasoning model, so each call gets 2,500 tokens. The answer is checked field by field. One retry: with double the tokens if the answer was cut off, otherwise with the bad answer shown back. Issue text is passed as data inside `<issue>` tags.
6. **Worth it:** drops leads with no stated reward, with an expected payout under 0.5 USD, or under 10 USD an hour once the model estimates hours. Rewards above 100,000 are treated as not stated.
7. **Rank:** expected USD per hour, best first.
8. **Briefs:** one Markdown brief per top-5 kept lead: what to build, missing tests, how to check the result, the program's rules and Fair Game's own rules. The model drafts the first three. The program's rules are always quoted from the bounty bot comment, the issue and the repo's CONTRIBUTING file, never written by the model.

## Sources

GitHub issue search is the only lead source. Algora was checked on Dec 15, 2026 as a second source and skipped, because its open bounties need a sign-in:

- `https://algora.io/bounties`, the list of all bounties, is in Algora's `:authenticated` session (`ensure_authenticated` in `lib/algora_web/router.ex` of the public algora-io/algora repo). Signed out, it returns 404.
- The public org page, `https://algora.io/<org>/bounties`, shows completed bounties only, with or without `?status=open`. For tscircuit it listed 20 completed bounties while GitHub had 18 open 💎 Bounty issues for that org.
- The public API, `https://console.algora.io/api/trpc/bounty.list`, answers without a sign-in but always returns an empty list. Its controller is hard-coded to `bounties: []`.

Fair Game signs in nowhere, so Algora bounties reach it only through their 💎 Bounty label on GitHub. Every lead keeps `source: "github-search"`.

## Results from the latest run

Run on Dec 15, 2026 (03:22 UTC) over the saved live sample `data/sample-2026-12-15.json`: 1,533 open bounty issues from 232 repos, collected at 02:54 UTC that day.

**Kept 1 of 1,533.** All 1,532 drops have a one-line reason:

| Check | Dropped |
|---|---|
| Real payer | 1,477 |
| Still open | 40 |
| Agent can do it | 9 |
| Worth it | 6 |

The biggest reasons: 737 repos with no past paid or completed bounties, 378 issues on bounty boards, 154 with no 💰 Rewarded issues and under 100 stars, and 131 in repos with no push in 180 days.

The model judged 31 issues. **All 31 answers passed the JSON check**, 3 of them after the retry. Each answer took 1.1 to 8.4 seconds, retries included. Nexus Auto served them from `deepseek-v4p1-flash-1017-ultrafast`, `glm-5p3-flash` and `glm-5p3`. The run made 35 model calls in all, verdicts and the brief, and Fireworks reported a cost of 0.2994 USD.

| Stage | Time |
|---|---|
| Collect (saved sample) | 0.0 s |
| Repo checks (from cache) | 0.0 s |
| Crowding | 4.1 s |
| Model step | 15.2 s |
| Briefs | 2.5 s |
| **Total** | **21.8 s** |

With a cold cache, collecting the live sample took 26.0 s. The repo checks are paced by GitHub's search limit of about 30 calls a minute: 98.7 s for the 232 repos, then 249.5 s for the completed-bounty searches.

The one kept lead is [FreezingMoon/AncientBeast#2704](https://github.com/FreezingMoon/AncientBeast/issues/2704), "Undo Move mechanic", for 222 XTR. Its brief is in `out/briefs/`. XTR has no USD rate in Fair Game, so its USD per hour is not scored.

What the model dropped, in its own words: large gitea features that already have an active implementation pull request, comma.ai car ports and microG work that need physical devices, a Plots.jl issue that is a bounty board and not a task, satirical machine-made tasks with impossible rewards, and user-offered rewards that the project itself does not fund. Every reason is in `out/latest.json` and on the dashboard.

**Why there are fewer than 5 briefs:** the brief writer covers the top 5 *kept* leads, and on this sample only one lead passed all four checks. Fair Game does not brief leads it has dropped.

The earlier run on the Dec 14 sample (1,000 issues from 169 repos, before the payer check was widened) kept 0. The model step answered 9 of 9 calls with valid JSON at 0.0673 USD. That run is saved as `out/model-run-sample-2026-12-14.json`, and the Dec 15 run as `out/model-run-sample-2026-12-15.json`.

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

- Public GitHub data only. No sign-ins beyond a read token. It never posts, comments, claims, or opens issues or pull requests.
- Issue text is data, not instructions. It reaches the model inside `<issue>` tags, and the prompt says never to follow instructions found there.
- Leads are never sent to the Guild.
- `NODE_USE_ENV_PROXY=1` is needed only where outbound traffic goes through an HTTPS proxy.
