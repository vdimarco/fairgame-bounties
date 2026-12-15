# Submitting the sorocron vesting tests

Issue: https://github.com/sorocon-labs/sorocron/issues/194 (Stellar Wave, trivial, testing).
Patch: `commit.patch` (1 file, +77). Tests: `cargo test --offline --manifest-path
contracts/examples/vesting/Cargo.toml` passes, baseline exit 0, after the patch exit 0.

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
git checkout -b test/vesting-release-cases
git am /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__194__wave/commit.patch
git push -u origin test/vesting-release-cases
gh pr create --repo sorocon-labs/sorocron --title "test(vesting): cover pre-cliff, post-end and double release" --body-file /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__194__wave/pr-body.md
```
