Closes #236.

`NewJob` now keeps a draft list of up to 20 jobs, shows the total deposit for the draft, and submits the whole list in one `createJobs` call. If the transaction fails, the error is shown against the draft/job so the owner can fix it and retry; adding beyond 20 is blocked with a clear message.

Adds `app/src/pages/NewJob.test.tsx` covering adding to the list, the 20-job cap, and a single `createJobs` call with the expected jobs and deposits.

Verification: `npm test` passes (app suite), network off.

Written with model assistance; reviewed before sending.
