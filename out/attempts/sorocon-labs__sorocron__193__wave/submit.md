# Submitting the sorocron flag-resolver per-job flag

Issue: https://github.com/sorocon-labs/sorocron/issues/193 (Stellar Wave, trivial, module:examples).
Patch: `commit.patch` (2 files, +77/-1). Tests: `cargo test --offline -p
sorocron-example-flag-resolver` passes, baseline exit 0, after the patch exit 0.

Note: the issue's acceptance list says "Snapshot regenerated"; the added tests are plain
unit tests and produced no snapshot change. Check whether the maintainer expects a snapshot
update before submitting.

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
git checkout -b feat/flag-resolver-per-job
git am /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__193__wave/commit.patch
git push -u origin feat/flag-resolver-per-job
gh pr create --repo sorocon-labs/sorocron --title "feat(flag-resolver): per-job ready flag" --body-file /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__193__wave/pr-body.md
```
