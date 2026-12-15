Closes #233.

When assigned windows are on (`config.grace_period > 0`), `JobDetail` calls the SDK's `assignedKeeper(job_id)` and shows an "Assigned keeper" section with the keeper address and when the window ends. When windows are off, the section is not rendered and the SDK call is skipped.

Adds `app/src/pages/JobDetail.assignedKeeper.test.tsx` covering both cases and the error/loading path.

Verification: `npm test` passes (app suite), network off.

Written with model assistance; reviewed before sending.
