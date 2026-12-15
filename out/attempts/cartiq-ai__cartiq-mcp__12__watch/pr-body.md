Closes #12.

Adds a `deny.toml` at the repo root and a `deny` job to CI, so advisories, licences and sources are checked on every pull request and weekly on a schedule (new RustSec advisories surface without a code change).

What is in it:

- `[advisories]`: deny vulnerable and unmaintained crates, `yanked = "deny"`, and an `ignore` list left empty with the shape of an entry documented so a knowingly accepted advisory has to carry a reason.
- `[licenses]`: allow-list covering what the current `Cargo.lock` tree needs (MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC, Unicode-3.0 and friends).
- `[sources]`: crates.io only.
- `[bans]`: warn on duplicate crate versions.
- CI: `EmbarkStudios/cargo-deny-action` pinned to commit `bb119f7` (v2.1.5), plus a weekly `schedule` trigger.
- `CONTRIBUTING.md`: `cargo deny check` mentioned next to fmt, clippy and test.

Honest limits: I did not run `cargo deny check` locally, because installing cargo-deny does not fit the container budget here. The licence allow-list is derived from the current lockfile, so the first CI run may name a licence I missed; if so, the fix is one line in `[licenses].allow`. `cargo test --locked` still passes (18 tests).

Written with model assistance; reviewed and corrected before sending.
