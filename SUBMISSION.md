# Fair Game: HackerSquad submission

Submit from the buildathon dashboard by **Sunday, Dec 20 at 8:59 PM Pacific** (11:59 PM Toronto, Monday Dec 21 at 04:59 UTC). HackerSquad moved the deadline three hours earlier on Dec 17.

## What the form asks for

| Field | What to enter |
|---|---|
| Project name | Fair Game |
| Project description (180 characters at most) | See below. 167 characters. |
| Public GitHub repository | https://github.com/vdimarco/fairgame-bounties |
| Demo video | Your own recording from `DEMO.md`, in your own voice. HackerSquad says aim for about 4 minutes, with 5 minutes as the limit. Submit one video only. Do not use the videos in `submission/2026-12-15/`: they have an AI voiceover, and the rules say that makes an entry ineligible. |
| Track | Indie. You built it alone, and Indie judges ambition, originality, Nexus use and whether it works from start to finish. |
| Model category | Open only, or Open + closed. Pick what your Nexus Usage chart shows. Fair Game's own calls went only to open models (DeepSeek and GLM). If your Claude Code sessions sent turns to Anthropic models through Nexus, pick Open + closed. |
| Nexus screenshots | Two, from your own Nexus account, with private details hidden: first **Analytics → Usage** (the usage chart with total tokens and model names), then **Savings** (estimated savings and spend, with the build dates if they show). Keep your Nexus account ID visible. Hide API keys, email addresses and billing details. |
| How you used Nexus | See below. |
| Technologies used | See below. |
| Nexus account ID | Copy it from your Nexus profile settings. |
| Social profiles | Your LinkedIn, X and Discord profiles. Say which ones you do not have. |

## Project description (167 characters)

The form asks for who it is for, the problem and the approach.

For people who run coding agents: Fair Game drops fake, taken and crowded GitHub bounties with a reason, ranks the rest with Fireworks Nexus and drafts tested patches.

## How I used Nexus

I built Fair Game in Claude Code connected to Fireworks Nexus with `nexus claude --model auto`, during the buildathon week. Fair Game itself also calls Nexus Auto: each GitHub issue that passes the cheap checks goes to model `auto`, eight at a time, and comes back as JSON with a verdict on payer, availability, scope, effort and reward. Fair Game checks every field and retries once. On the Dec 15 run of 1,533 issues, all 28 verdicts passed the check, one after a retry, and Nexus Auto served them from Ultra-fast DeepSeek and from GLM. The solver uses Nexus Auto to plan, write patches and add tests, and then runs the tests in Docker with no network. Across 30 attempts on real bounty issues, 15 ended with their tests passing.

## Technologies used

- **Coding agent:** Claude Code, connected to Fireworks Nexus with `nexus claude --model auto`.
- **Paid API:** Fireworks Nexus (model `auto`) for verdicts, briefs and solver patches.
- **Other:** Node.js 22, the GitHub REST and GraphQL APIs (free, with a personal token), and Docker for the solver's offline test runs. No other paid APIs.

## Results to quote (all from saved runs on Dec 15, 2026)

- **Scout:** 1,533 open bounty issues from 232 repos, 1 kept, 1,532 dropped, each with a one-line reason: real payer 1,477, still open 43, agent can do it 8, worth it 4. The run took 53.7 s with the repo cache warm, and Fireworks reported 0.5329 USD for its model calls, near misses and brief. Evidence: `submission/2026-12-15/Fair-Game-run-2026-12-15.zip`.
- **Race clock:** of 416 closed, paid 💎 Bounty issues, the first linked pull request came a median of 4.1 hours after the bounty label. Evidence: `out/race-clock.json`.
- **Solver:** 30 attempts saved in `out/attempts/`. 15 ended with tests passing, 4 with tests failing, 6 stopped because the repo's tests already failed before any edit, 4 found no test runner, and 1 failed to install. 11 of the 15 passing attempts are on one repo, sorocon-labs/sorocron, and 6 of the 15 ran the tests for one package or file, not the repo's whole suite.
- **Model spend:** 4.00 USD across 47 runs, as Fireworks reported it, in `out/spend.json`.

## Prior work

Clanksmith and its Guild were built before the buildathon. Fair Game includes an unchanged copy of the Guild's lead import code (MIT) in `vendor/clanksmith/`, from commit `6af982e` of github.com/vdimarco/clanksmith, and runs it only on this computer for a dry run. Everything else in the repo was written during the buildathon, starting Dec 14, 2026.

## AI assistance

Claude Code, connected to Fireworks Nexus on Nexus Auto, wrote most of the code while I directed and reviewed it. Inside the tool, Nexus Auto writes the verdicts, the briefs and the solver's patches and tests. I review every patch myself, and Fair Game never posts, comments or claims work.

## Before you press Submit

- [ ] Your own voice is the only voice in the video.
- [ ] The video goes in this order: the problem, your walkthrough, the working demo, and "My favorite feature about Fireworks Nexus is…" with an example.
- [ ] Both Nexus screenshots are from your registered account, show your Nexus account ID, and hide keys, email and billing.
- [ ] Nexus account ID and your LinkedIn, X and Discord profiles are in the form.
- [ ] The repo opens for someone who is not signed in.
- [ ] Save a copy of what you submitted, with the time.
