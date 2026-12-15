Closes #195.

Adds one test in `contracts/examples/counter/src/lib.rs` that schedules `increment(1)` through the `sorocron-testkit` harness, runs the job, advances past the interval, runs it again, and checks the counter goes 0 → 1 → 2 (and 3 on a third run). It also asserts the job's initial state (function, target, balance, next_run) before the first run.

`contracts/examples/counter/Cargo.toml` gains `sorocron-testkit` as a dev-dependency, the same path dependency the other example crates use for tests.

Verification: `cargo test --offline -p sorocron-example-counter` passes in the sandbox (baseline exit 0 before the change, exit 0 after), network off.

Written with model assistance; reviewed before sending.
