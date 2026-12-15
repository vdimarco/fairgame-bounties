Closes #194.

Adds three tests to `contracts/examples/vesting/src/lib.rs`, using the existing testkit setup: `release_vested` before the cliff (nothing vested, call errors), after the schedule end (full amount released once), and twice in the same ledger (second call releases nothing more). The contract code is unchanged.

Verification: `cargo test --offline --manifest-path contracts/examples/vesting/Cargo.toml` passes in the sandbox (baseline exit 0 before the change, exit 0 after), network off.

Written with model assistance; reviewed before sending.
