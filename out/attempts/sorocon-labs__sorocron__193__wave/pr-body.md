Closes #193.

`FlagResolver` keeps the global `set_ready` and adds `set_ready_for(job_id, ready)` with admin auth. `should_run(job_id)` returns the per-job flag when one is set, otherwise falls back to the global flag. The contract interface in `contracts/interfaces/example_flag_resolver.rs` is updated with the new entry point.

Adds tests for: per-job flag overriding the global flag in both directions, fallback to the global flag, independence of per-job flags, and admin-only access.

Verification: `cargo test --offline -p sorocron-example-flag-resolver` passes in the sandbox (baseline exit 0 before the change, exit 0 after), network off.

Written with model assistance; reviewed before sending.
