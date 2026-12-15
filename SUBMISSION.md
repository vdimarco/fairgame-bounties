# Fair Game: submission copy

Use this for the HackerSquad form when it opens Friday, Dec 18. Submit by Sunday, Dec 20, 11:59 PM PT.

## Name

Fair Game

## One-line pitch

A trust filter for agent work: it reads every open GitHub bounty issue and keeps only real, open, paid work a coding agent can do.

## Short description (form-sized)

Bounty issues on GitHub are full of traps: projects that never pay, work someone already finished, tasks that need hardware. Fair Game reads them all and keeps only the ones worth an agent's time, with a one-line reason for every drop, filed under four checks: real payer, still open, agent can do it, and worth it. It ranks what is left by expected dollars per hour, writes a work brief for the top five, builds a one-page dashboard, and produces a patch whose tests pass in a sandbox with no network and no keys.

## How it uses Fireworks

Every surviving issue goes to Fireworks Nexus with model `auto` and strict JSON: one call per issue, eight at a time, with a checked schema and a single retry. On the saved run the model judged 32 issues, all 32 answers passed the JSON check, and Fireworks reported 0.24 USD for the run. The solver uses the same model for planning and edit rounds inside a Docker sandbox.

## Evidence

- Repo: https://github.com/vdimarco/fairgame-bounties
- Saved run: 1,533 issues from 232 repos, 2 kept, 1,531 dropped with reasons, every stage timed (`out/latest.json`, dashboard in `out/index.html`).
- Solver: a green patch on Scottcjn/Rustchain#179, 6 tests passing with network off (`out/attempts/`).
- The pipeline needs about 20 GitHub requests per run: discovery search plus batched GraphQL for repo facts, monitoring and crowding.

## Longer write-up (if the form asks for more)

Fair Game answers a question every agent team hits: which of the thousands of open bounty issues are actually worth attempting? It collects from GitHub search in two lanes, one for discovery and one for monitoring known repos. It drops repos that never pay, forks, archived repos, bounty boards and idle projects. It drops issues that are assigned, already paid, or already fixed by a merged pull request. It reads the comments to count who is trying right now, weighting the last 30 days so years-old attempts do not count as competition. A Fireworks model with model `auto` judges scope, testability and hours as strict JSON. What survives is ranked by expected dollars per hour, briefed, and handed to a solver that clones the repo, installs dependencies with network, then runs every test with `--network none`, `--cap-drop ALL` and no keys in the container. Nothing is ever posted, commented or claimed: Fair Game only reads public data, and a person reviews and submits any patch.

## Claims to keep honest

- The green solver run is the new test file the agent wrote; the repo's own suite was not green before the edit either.
- The two kept leads on the saved run pay in SIGUSD and RTC, which Fair Game does not price in USD, so neither is scored per hour.
- A fresh live run is recorded after the token is exported; numbers in the demo come from the screen, not from this file.
