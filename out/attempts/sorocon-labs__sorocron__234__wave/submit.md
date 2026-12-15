# Submitting the sorocron pause-polling-while-hidden patch

Issue: https://github.com/sorocon-labs/sorocron/issues/234 (Stellar Wave, trivial, module:app).
Patch: `commit.patch` (2 files, +180/-3). Tests: `npm test` passes in the sandbox, baseline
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
git checkout -b feat/pause-polling-when-hidden
git am /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__234__wave/commit.patch
git push -u origin feat/pause-polling-when-hidden
gh pr create --repo sorocon-labs/sorocron --title "feat(app): pause registry polling while the tab is hidden" --body-file /home/von/fairgame-bounties/out/attempts/sorocon-labs__sorocron__234__wave/pr-body.md
```
