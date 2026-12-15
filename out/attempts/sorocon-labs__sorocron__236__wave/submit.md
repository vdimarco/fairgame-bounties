# Submitting the sorocron create-jobs-in-one-transaction patch

Issue: https://github.com/sorocon-labs/sorocron/issues/236 (Stellar Wave, high, module:app).
Patch: `commit.patch` (2 files). Tests: `npm test` passes in the sandbox, baseline exit 0,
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
git checkout -b feat/create-jobs-in-one-transaction
git am /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__236__wave/commit.patch
git push -u origin feat/create-jobs-in-one-transaction
gh pr create --repo sorocon-labs/sorocron --title "feat(app): create several jobs in one transaction" --body-file /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__236__wave/pr-body.md
```
