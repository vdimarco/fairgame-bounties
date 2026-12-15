# Submitting the nklave runbook

Issue: https://github.com/cryptuon/nklave/issues/44 (no reward stated).
Patch: `out/attempts/cryptuon__nklave__44__watch/commit.patch` (3 files, 417 insertions).
Commit is on a clone at /tmp/claude-1000/s/302254630085/scratchpad/nklave, branch created from
upstream main.

The solver wrote the runbook; two defects from review were fixed by hand before export:

1. The restore step renamed the old PVC. Kubernetes refuses that: `metadata.name` on a
   PersistentVolumeClaim is immutable. The flow now takes a VolumeSnapshot of the claim,
   deletes it, and recreates it with `dataSource` pointing at the snapshot being restored.
2. The live-copy order in 3.2 was backwards. Copying the log first can pair a newer
   checkpoint with an older log tail. The checkpoint is now copied first.

The runbook has NOT been run against a live signer with test keys, which the issue's
acceptance asks for. The PR body says so plainly.

## Steps

1. Fork: open https://github.com/cryptuon/nklave/fork and create the fork under your
   account. (Auto mode blocks `gh repo fork`, as it did for Rustchain.)
2. Then I push the branch and open the pull request, or you run:

```bash
git clone https://github.com/<your-user>/nklave.git /tmp/nklave
cd /tmp/nklave
git checkout -b docs/backup-restore-runbook
git am /home/von/fairgame-bounties/out/attempts/cryptuon__nklave__44__watch/commit.patch
git push -u origin docs/backup-restore-runbook
gh pr create --repo cryptuon/nklave --title "Backup, restore and disaster-recovery runbook for signer state" --body-file /home/von/fairgame-bounties/out/attempts/cryptuon__nklave__44__watch/pr-body.md
```
