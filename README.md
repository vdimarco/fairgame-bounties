# Fair Game

Fair Game reads GitHub issues that offer a bounty and keeps only real, open, paid work. It drops each fake, stale or crowded issue with a one-line reason, ranks the rest, and writes them in the lead format that Clanksmith Guild imports.

Built for the Fireworks Ultra-fast Buildathon (Dec 14 to 20, 2026). This repo was started on Dec 14, 2026.

## Run it

Needs Node.js 22 or later. No packages to install.

```
export GITHUB_TOKEN=...          # any GitHub token with public read access
export FIREWORKS_API_KEY=...     # Fireworks Nexus key, for the model step
npm test
npm run sample                   # collect up to 1,000 open bounty issues and save them to data/
node src/cli.mjs --sample data/sample-2026-12-14.json
```

Flags: `--limit N`, `--sample FILE` (use a saved sample), `--save-sample FILE`, `--no-model`.

Output: `out/latest.json` (every lead, kept or dropped, with reasons and timings), `out/briefs/*.md` (top 5) and `out/guild-leads.json` (the Guild payload, with `dryRun: true`; Fair Game does not send it).

## Steps

1. **Collect:** GitHub search for open issues with Algora's 💎 Bounty label, then the plain `bounty` label, up to 1,000.
2. **Repo checks:** one repository search per batch of repos, then one issue search per live repo for past 💰 Rewarded issues. Drops archived repos, forks, repos with no push in 180 days, and repos with no past paid bounties. Cached for a day in `data/repo-cache.json`.
3. **Issue checks:** drops issues that are assigned or already marked paid.
4. **Crowding:** reads comments and the timeline of each survivor, eight issues at a time. Counts distinct people who posted `/attempt` or `/claim`, and linked pull requests. Drops an issue whose linked pull request is merged.
5. **Model step:** one call per survivor to Fireworks Nexus Auto (model `auto`) at `https://api.fireworks.ai/inference/v1/chat/completions`, eight at a time. Returns JSON (real payer, still open, agent can do it, effort, reward, reason), checked field by field, with one retry. Issue text is passed as data inside `<issue>` tags.
6. **Rank:** reward times chance of winning, divided by estimated hours. Chance of winning falls with each person and pull request already on the issue.
7. **Briefs:** one Markdown brief per top-5 kept lead in `out/briefs/`: what to build, missing tests, how to check the result, the program's rules and Fair Game's own rules. With a Fireworks key the model (`auto`) drafts the first three as JSON, checked, with one retry; without one they come from the issue text. The program's rules are always quoted from the bounty bot comment, the issue and the repo's CONTRIBUTING file, never written by the model.

## First run (Dec 14, 2026, cheap checks only)

1,000 open issues from 169 repos. Kept 10. Dropped: no past paid bounties in the repo 836, no push in 180 days 87, archived 46, already paid 12, fork 9. First run 61 seconds (repo checks); the same run from cache 2 seconds.

That run was in a sandbox that blocks GitHub's comment and timeline endpoints, so crowding was not counted. The model step did not run (no Fireworks key yet).

## Prior work

Clanksmith and its Guild are prior work by the same author: the `POST /guild/admin/import-leads` endpoint, its lead format, duplicate check and payer gate. Fair Game only writes leads in that format.

## Notes

- Public data only. No sign-ins, no posting, no claiming.
- `NODE_USE_ENV_PROXY=1` is needed only where outbound traffic goes through an HTTPS proxy.
