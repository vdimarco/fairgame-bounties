Closes #201.

Adds boundary tests to `contracts/examples/timelock-resolver/src/lib.rs` at `eta - 1` (still queued), `eta` (ready), `eta + window` (expired — the window is exclusive) and `eta + window + 1` (expired), plus a zero-length window case. Each test checks the proposal state and whether the bound job is due.

Verification: `cargo test --offline -p sorocron-example-timelock-resolver` passes in the sandbox (baseline exit 0 before the change, exit 0 after), network off.

Written with model assistance; reviewed before sending.
