Closes #231.

Adds render tests for the Overview and Registry pages:

- `app/src/pages/Overview.test.tsx` — renders with the shared fixture config, checks the job status breakdown and escrow total.
- `app/src/pages/Registry.test.tsx` — renders admin settings and upgrade state, including a pending upgrade.
- `app/src/test/fixtures.ts` — adds the fixture pieces both pages need (status map, config with a pending upgrade, fixed `NOW`).

Verification: `npm test` passes (17 app test files, 108 tests), network off.

Written with model assistance; reviewed before sending.
