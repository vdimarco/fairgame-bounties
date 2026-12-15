# Submitting the cartiq-mcp patch

Issue: https://github.com/cartiq-ai/cartiq-mcp/issues/12 (no reward stated; this is for the
patch and the repo, not for money).
Patch: `out/attempts/cartiq-ai__cartiq-mcp__12__watch/commit.patch` (3 files, 55 insertions).
Tests: `cargo test --locked` in `rust:1-bookworm` gives 18 passed, 0 failed.

What the solver wrote, and what I added by hand: the model produced `deny.toml` and the
CONTRIBUTING line, but the solver's path guard refuses `.github/`, so the CI job in
`.github/workflows/ci.yml` is mine. I pinned `EmbarkStudios/cargo-deny-action` to
`bb119f768ea239e765aeaef5769558d4f21213aa` (v2.1.5), resolved from the tag rather than typed.

Not proven: `cargo deny check` itself was never run, because installing cargo-deny does not fit
the 10-minute install budget. The deny.toml licence allow-list is the model's reading of
`Cargo.lock`, not a measured result. Expect the first CI run to name any missing licence.

## Steps

1. Fork: open https://github.com/cartiq-ai/cartiq-mcp/fork and create the fork under your
   account. (I cannot run `gh repo fork`; auto mode blocks it.)
2. Then I push the branch and open the pull request, or you run:

```bash
git clone https://github.com/<your-user>/cartiq-mcp.git /tmp/cartiq
cd /tmp/cartiq
git checkout -b ci/cargo-deny
git am /home/von/fairgame-bounties/out/attempts/cartiq-ai__cartiq-mcp__12__watch/commit.patch
git push -u origin ci/cargo-deny
gh pr create --repo cartiq-ai/cartiq-mcp --title "Check advisories, licences and sources with cargo-deny in CI" --body-file /home/von/fairgame-bounties/out/attempts/cartiq-ai__cartiq-mcp__12__watch/pr-body.md
```
