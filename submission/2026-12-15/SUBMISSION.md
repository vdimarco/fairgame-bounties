# Fair Game · HackerSquad submission draft

Fireworks Ultra-fast Buildathon

The form opens Friday, December 18, 2026 and closes Sunday, December 20 at 11:59 PM Pacific time (Monday, December 21 at 2:59 AM in Montréal).

## Project name

Fair Game

## One-line pitch

Fair Game finds GitHub bounties worth a coding agent’s time and explains each rejection.

## Repository URL

https://github.com/vdimarco/fairgame-bounties

## Video URL

[Follow the HackerSquad video instructions for Fair-Game.mp4. Add the shareable link here if required.]

## Short write-up

A GitHub issue can still say “open” after someone merges the fix. I built Fair Game so developers can catch that before sending a coding agent to repeat the work.

Fair Game checks payout history, comments and linked pull requests. Fireworks Nexus Auto reviews the remaining issues in parallel, assessing scope, testability and effort. Fair Game validates each verdict, explains every rejection and writes briefs for the top leads.

For a supported project, the solver checks the baseline, drafts a patch and runs tests offline in Docker. I review the diff and decide what to submit.

## How it uses Fireworks

Fair Game sends up to eight issues at a time to Fireworks Nexus Auto. It checks each JSON response field by field and retries once if needed. Auto routed this demo’s reviews to DeepSeek and GLM. The solver uses the same model setting to plan changes, write patches and add tests.

## Builders and tools

- **Builders** — Vaughn DiMarco (confirm the Git author’s name and add any other contributors)
- **Track** — [Choose Indie or Startup.]
- **Coding agent** — [Confirm the agent used with Nexus. The project setup notes mention Claude Code.]
- **Model option** — Nexus Auto

## Prior work

I built the scout, dashboard, brief writer and solver during the buildathon. The local export check reuses my existing MIT-licensed Clanksmith Guild importer.

## AI assistance

Nexus Auto assessed bounties, wrote briefs and drafted patches and tests. Codex helped prepare the demo and submission copy. The demo uses synthetic narration.

## If the form has tighter limits

### Shorter pitch

Find GitHub bounties worth a coding agent’s time.

### Shorter write-up

Fair Game checks GitHub bounties for past payouts and competing work. Fireworks Nexus Auto assesses scope and effort. Fair Game ranks leads, explains rejections and can draft a patch with tests for human review. The local export check reuses my Clanksmith Guild importer.

## Optional demo results

On December 15, Fair Game screened 1,533 issues from a saved GitHub sample in 53.7 seconds using cached repo facts and fresh comments and pull requests. It kept one lead and explained 1,532 drops. All 28 verdicts passed validation, one after a retry. Fireworks reported $0.5329 for the scout. The separate Rustchain example shows an earlier patch with six passing tests in one new file. The full suite was unverified.

## Private activity note template

I used Nexus Auto in Fair Game to assess the scope of GitHub issues, draft work briefs and generate candidate patches and tests. The December 15 scout routed reviews to DeepSeek and GLM. My Nexus dashboard shows estimated savings of [add amount].

## Private evidence and final checks

- Through the official private channel, attach one redacted Nexus dashboard screenshot per builder from their registered account. Include the models used, December 14–20 usage or spend when visible, and estimated savings. Add a short note for each builder explaining how their Nexus activity contributed to Fair Game.
- Keep credentials, private prompts, billing details and unrelated work out of the screenshots. Keep private evidence out of the public repo and video.
- Test judge access to the repository and demo. Save a timestamped copy of the final entry.

[HackerSquad event](https://hackersquad.io/events/fireworks-ultra-fast-buildathon) · [Video guide](https://ultra-fast-buildathon.fireworks.ai/what-to-submit) · [Rules, section 6](https://ultra-fast-buildathon.fireworks.ai/rules)
