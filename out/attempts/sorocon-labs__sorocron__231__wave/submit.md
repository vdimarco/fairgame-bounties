# Submitting the sorocron Overview/Registry page tests

Issue: https://github.com/sorocon-labs/sorocron/issues/231 (Stellar Wave, trivial, testing, module:app).
Patch: `commit.patch` (3 files, +236/-1). Tests: `npm test` passes in the sandbox (17 app test
files, 108 tests), baseline exit 0.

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
git checkout -b test/overview-registry-pages
git am /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__231__wave/commit.patch
git push -u origin test/overview-registry-pages
gh pr create --repo sorocon-labs/sorocron --title "test(app): render tests for Overview and Registry pages" --body-file /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__231__wave/pr-body.md
```
