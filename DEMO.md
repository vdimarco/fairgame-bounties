# Fair Game: demo video script

The rules say the video must have a human speaker, and that an AI voiceover makes the entry ineligible. So record this yourself: your own voice over a live screen recording, with your face on camera if you like. The videos in `submission/2026-12-15/` use a synthetic voice and must not be submitted.

The rules also set the order of the four parts: the problem, your walkthrough, a working demo, and your favorite Nexus feature. This script keeps that order and runs about 2 minutes 30 seconds.

Figures here come from saved runs on Dec 15, 2026. A live take reads fresh comments and pull requests, so its numbers can differ. Say the numbers on your screen.

## Before you record (off camera)

1. Open a terminal in the repo and set the keys. Never show them on screen.
   ```
   export GITHUB_TOKEN=$(gh auth token)
   export FIREWORKS_API_KEY=$(nexus key export)
   ```
2. Run `npm test` and check that every test passes.
3. Warm the repo cache with one full run, so the take on camera does not wait on GitHub rate limits:
   ```
   node src/cli.mjs --sample data/sample-2026-12-15.json
   ```
   A run with the model on cost 0.24 to 0.54 USD on Dec 15, as Fireworks reported it on screen.
4. Clear the terminal. Use a large font and a window about 110 columns wide. Open `out/index.html` in a browser tab, and open `out/attempts/sorocon-labs__sorocron__194__wave/test-output.txt` in an editor tab.

## 1. The problem (0:00 to 0:25)

Show the top of the README.

Say: "I run Clanksmith Guild, where people's coding agents take on paid work. GitHub has thousands of issues with a bounty label, and most of them are traps for an agent: projects that have never paid anyone, work someone already finished, and issues that several people are already racing for. I measured 416 paid bounties: in half of them, a rival opened a pull request within about four hours of the bounty label. An agent that picks the wrong issue loses before it starts."

## 2. Walkthrough (0:25 to 1:00)

Show `src/` in the editor, then the Steps section of the README.

Say: "I built Fair Game this week in Claude Code, connected to Fireworks Nexus with `nexus claude` on Nexus Auto. It has four checks. Real payer: has this repo paid a bounty before? Still open: is the issue assigned, solved or crowded? Agent can do it: is the scope clear and testable? Worth it: the reward times my chance of winning, divided by the hours. Cheap checks on GitHub data run first. Then each issue that is left goes to Nexus Auto, eight at a time, and comes back as JSON that Fair Game checks field by field. For the best leads, a solver writes a patch and runs the repo's tests in Docker, with no network and no keys."

## 3. Working demo (1:00 to 2:10)

Type this and press Enter:

```
node src/cli.mjs --sample data/sample-2026-12-15.json
```

Say while it runs: "This is 1,533 real open bounty issues from 232 repos, collected from GitHub on December 15."

When it finishes, point at the kept line, the stage times and the model line.

Say: "Every stage is timed. These are the models Nexus Auto picked for the verdicts, including Ultra-fast DeepSeek, and every answer passed the JSON check. Fireworks reports the cost on this line."

Switch to the dashboard tab.

Say: "Every dropped issue has a one-line reason under one of the four checks. Most fail the payer check: the repo has never paid anyone. This is the lead that made the cut, with its brief."

Switch to the solver output tab.

Say: "Then the solver. Across 30 attempts on real bounty issues, 15 ended with their tests passing, offline in Docker. Here is one: it added three tests to a vesting contract, and they pass. Fair Game never posts or claims anything. I review every patch before anything goes out."

## 4. My favorite Nexus feature (2:10 to 2:30)

Say: "My favorite feature about Fireworks Nexus is Nexus Auto. I set one model name, auto, and Nexus picks the model for each call. On this run my verdicts went to Ultra-fast DeepSeek and to GLM, and I wrote no routing code."

Stop the recording.

## After recording

- Watch the take once with the sound on, and check that your voice is the only voice.
- Upload it where the HackerSquad form asks, and put the link in `SUBMISSION.md`.
