Closes #232.

`JobDetail` calls `isTargetHalted(job.target)` and shows a "Target halted" warning banner when the admin has halted the target, explaining that the job will fail with `TargetHalted` until the target is unhalted or the job is withdrawn. The banner is not rendered when the target is healthy or the check fails.

Adds `app/src/pages/HaltedTarget.test.tsx` covering the halted and healthy cases.

Verification: `npm test` passes (app suite), network off.

Written with model assistance; reviewed before sending.
