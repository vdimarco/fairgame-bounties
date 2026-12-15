# Vendored Clanksmith Guild lead import

Copied without changes from the public repo https://github.com/vdimarco/clanksmith (MIT, see LICENSE).

- Source commit: `6af982ef2caa25afcb62b5fc0ad97183e307ce68` (main, 2026-12-14 22:26 UTC, "Track Guild acquisition through verification, connection and receipts (#133)")
- Copied on 2026-12-15.
- Files: `worker/guild/leads.mjs` and the files it imports, directly or through them:
  `competition.mjs`, `test-mode.mjs`, `bounty.mjs`, `reward-floor.mjs`.

Fair Game runs `importLeads()` from these files locally, on `out/guild-leads.json`, with an empty job store
(`npm run guild-dryrun`). It never calls `POST /guild/admin/import-leads` and never contacts clanksmith.com.
The dry run replaces `fetch` with a function that throws, so a network call would fail the run.
