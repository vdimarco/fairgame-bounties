# Submitting the sorocron jobs-list-by-owner patch

Issue: https://github.com/sorocon-labs/sorocron/issues/206 (Stellar Wave, trivial, module:keeper).
Patch: `commit.patch` (3 files, +138/-4). Tests: full keeper-bot vitest suite passes in Docker
(18 files, 114 tests, including the 6 new ones in src/jobsList.test.ts).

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
git checkout -b feat/jobs-list-by-owner
git am /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__206__wave/commit.patch
git push -u origin feat/jobs-list-by-owner
gh pr create --repo sorocon-labs/sorocron --title "feat(cli): use jobs_by_owner for jobs list --owner and --mine" --body-file /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__206__wave/pr-body.md
```
