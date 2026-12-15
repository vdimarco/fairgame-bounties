Closes #206.

`jobs list --owner` and `--mine` now call `cron.jobsByOwner(owner)` and load only that owner's jobs instead of fetching `allJobs()` and filtering in memory. A small `listJobs` helper in `keeper-bot/src/jobsList.ts` keeps the existing status filter and output unchanged.

Adds `keeper-bot/src/jobsList.test.ts` with 6 tests, including one asserting `allJobs` is not called when an owner is set.

Verification: full keeper-bot suite (`npm test --prefix keeper-bot -- --run`) — 18 files, 114 tests passed in Docker; the new tests are among them.

Written with model assistance; reviewed before sending.
