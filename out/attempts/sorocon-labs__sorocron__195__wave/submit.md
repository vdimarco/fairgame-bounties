# Submitting the sorocron counter test patch

Issue: https://github.com/sorocon-labs/sorocron/issues/195 (Stellar Wave label, trivial; no USD
amount on the issue; Wave points are paid through Drips/Stellar Wave).
Patch: `out/attempts/sorocon-labs__sorocron__195__wave/commit.patch` (2 files, +30/-1).
Tests: `cargo test --offline -p sorocron-example-counter` — baseline exit 0, after the patch
exit 0, network off (see test-output.txt).

## Program rule blocks automatic submission

The issue and CONTRIBUTING say: "Comment on this issue to ask for it, then wait until a
maintainer assigns it to you before you start." Stellar Wave work is applied for through the
drips-wave bot (comment on the issue; the bot records the application). Fair Game's own rules
forbid commenting or claiming, so this patch is prepared but not submitted.

## Steps when you want to submit

1. Open the issue and apply: comment that you'd like to work on it (Drips Wave application).
2. Once a maintainer assigns it, push the branch and open the PR:

```bash
git clone https://github.com/<your-user>/sorocron.git /tmp/sorocron
cd /tmp/sorocron
git checkout -b test/counter-through-registry
git am /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__195__wave/commit.patch
git push -u origin test/counter-through-registry
gh pr create --repo sorocon-labs/sorocron --title "test(counter): run increment through a scheduled registry job" --body-file /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__195__wave/pr-body.md
```
