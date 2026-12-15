# Submitting the Rustchain patch

Lead: https://github.com/Scottcjn/Rustchain/issues/179
Reward: 10 RTC. Repo was at commit `e1f3d5e331ebb4b5fafe135a49b90de9c8fa605b` when the attempt ran.
Patch: `out/attempts/Scottcjn__Rustchain__179/diff.patch` (5 files, 180 insertions, 3 deletions).

Fair Game did not push, fork or open anything. These steps are yours to run.

## Read first

- The green run is the new test file only: `python -m pytest -q tests/test_windows_miner_bundle.py` gave 6 passed in 0.19 s with network off. The repo's own suite was **already failing before the edit** (pytest exited 4 at baseline), so this patch does not claim the whole suite passes.
- The patch was written by a model from the brief, then checked only by those tests. Read the diff yourself before you send it.
- The endpoint change (`http://50.28.86.131:8088` to `https://50.28.86.131`) is a guess from the issue thread. Confirm it before submitting; drop that hunk if the thread does not support it.

## Commands

```bash
gh repo fork Scottcjn/Rustchain --clone=false
git clone https://github.com/<your-user>/Rustchain.git /tmp/rustchain
cd /tmp/rustchain
git checkout -b fix/windows-miner-tkinter-bundle
git apply -p1 /home/von/fairgame-bounties/out/attempts/Scottcjn__Rustchain__179/diff.patch
git add -A
git commit -m "Guard tkinter import and fix the Windows miner bundle

The PyInstaller build could start without tkinter, so the packaged miner
crashed with ModuleNotFoundError. Collect tkinter data files and add the
messagebox hidden import, guard the import in the miner, verify the exe
starts during setup, and cover the bundle with tests."
git push -u origin fix/windows-miner-tkinter-bundle
gh pr create --repo Scottcjn/Rustchain --title "Fix Windows miner bundle: tkinter data files, import guard, startup check" --body-file /home/von/fairgame-bounties/out/attempts/Scottcjn__Rustchain__179/pr-body.md
```

## PR body

Kept in `out/attempts/Scottcjn__Rustchain__179/pr-body.md`.

## Before you send

- Check the issue is still open and unclaimed; it had 1 person trying and 2 open pull requests when the attempt ran on Dec 15, 2026.
- Post `/attempt` on the issue first if the repo asks for it. Fair Game never does this.

## Submitted

Opened by hand on Dec 15, 2026 at the author's request: https://github.com/Scottcjn/Rustchain/pull/8784
Branch `fix/windows-miner-tkinter-bundle` on `vdimarco/Rustchain`, commit `d2fd172a`, 5 files, 180 additions, 3 deletions. No comment was posted on the issue and no `/attempt` was made.
