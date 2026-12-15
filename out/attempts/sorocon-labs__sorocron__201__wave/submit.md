# Submitting the sorocron timelock window-edge tests

Issue: https://github.com/sorocon-labs/sorocron/issues/201 (Stellar Wave, trivial, testing).
Patch: `commit.patch` (1 file, +74). Tests: `cargo test --offline -p sorocron-example-timelock-resolver`
passes, baseline exit 0, after the patch exit 0, network off.

## Blocked on the program rule

The issue asks contributors to comment and wait for a maintainer to assign it (Stellar Wave
application through the drips-wave bot). Fair Game's rules forbid commenting or claiming, so the
patch is prepared but not submitted.

## Steps when you want to submit

1. Apply on the issue (comment that you'd like to work on it); wait for assignment.
2. Push and open the PR:

```bash
git clone https://github.com/<your-user>/sorocron.git /tmp/sorocron
cd /tmp/sorocron
git checkout -b test/timelock-window-edges
git am /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__201__wave/commit.patch
git push -u origin test/timelock-window-edges
gh pr create --repo sorocon-labs/sorocron --title "test(timelock-resolver): cover execution window edges" --body-file /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__201__wave/pr-body.md
```
