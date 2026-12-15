# Submitting the sorocron job-page assigned keeper patch

Issue: https://github.com/sorocon-labs/sorocron/issues/233 (Stellar Wave, trivial, module:app).
Patch: `commit.patch` (2 files, +163/-4). Tests: `npm test` passes in the sandbox, baseline
exit 0, after the patch exit 0.

## Blocked on the program rule

The issue asks contributors to comment and wait for a maintainer to assign it (Stellar Wave
application through the drips-wave bot). Fair Game's rules forbid commenting or claiming, so the
patch is prepared but not submitted.

## Steps when you want to submit

1. Apply on the issue; wait for assignment.
2. Push and open the PR:

```bash
git clone https://github.com/<your-user>/sorocron.git /tmp/sorocron
cd /tmp/sorocron
git checkout -b feat/job-page-assigned-keeper
git am /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__233__wave/commit.patch
git push -u origin feat/job-page-assigned-keeper
gh pr create --repo sorocon-labs/sorocron --title "feat(app): show the assigned keeper and window end on the job page" --body-file /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__233__wave/pr-body.md
```
