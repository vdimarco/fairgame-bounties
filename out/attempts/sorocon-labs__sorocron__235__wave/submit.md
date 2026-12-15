# Submitting the sorocron My-jobs CSV export patch

Issue: https://github.com/sorocon-labs/sorocron/issues/235 (Stellar Wave, medium, module:app).
Patch: `commit.patch` (5 files). Tests: `npm test` passes in the sandbox, baseline exit 0,
after the patch exit 0.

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
git checkout -b feat/export-my-jobs-csv
git am /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__235__wave/commit.patch
git push -u origin feat/export-my-jobs-csv
gh pr create --repo sorocon-labs/sorocron --title "feat(app): export my jobs as CSV" --body-file /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__235__wave/pr-body.md
```
