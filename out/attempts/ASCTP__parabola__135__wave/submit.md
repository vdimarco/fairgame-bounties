# Submitting the parabola property-based tests

Issue: https://github.com/ASCTP/parabola/issues/135 (Stellar Wave, medium, testing/encoding).
Patch: `commit.patch` (4 files, +493: package.json, pnpm-lock.yaml, tests/helpers/property.ts,
tests/property.test.ts).
Tests: full suite passes in Docker, 44 files / 516 tests (24 new), network off — see
verify-run.txt.

Hand correction over the solver's diff: the solver wrote a local fast-check shim because it
cannot touch lockfiles. The submission patch drops the shim, imports the real `fast-check`
package, and includes the lockfile update from `pnpm install`.

## Blocked on the program rule

The issue asks contributors to comment and wait for a maintainer to assign it (Stellar Wave
application through the drips-wave bot). Fair Game's rules forbid commenting or claiming, so the
patch is prepared but not submitted.

## Steps when you want to submit

1. Apply on the issue; wait for assignment.
2. Push and open the PR:

```bash
git clone https://github.com/<your-user>/parabola.git /tmp/parabola
cd /tmp/parabola
git checkout -b test/property-based-amounts
git am /home/von/fairgame-bounties/out/attempts/ASCTP__parabola__135__wave/commit.patch
git push -u origin test/property-based-amounts
gh pr create --repo ASCTP/parabola --title "test: add property-based tests for amounts, encoding and CCTP decoding" --body-file /home/von/fairgame-bounties/out/attempts/ASCTP__parabola__135__wave/pr-body.md
```
