Closes #234.

`RegistryProvider` skips the refresh interval while `document.visibilityState === "hidden"` and refreshes once when the tab becomes visible again (on `visibilitychange`), without double-refreshing when the event fires while already visible.

Adds `app/src/state/registry.test.tsx` covering: no refresh while hidden, one refresh on return, and no extra refresh on redundant visibility events, using fake timers and a mocked visibility state.

Verification: `npm test` passes (app suite, 108+ tests), network off.

Written with model assistance; reviewed before sending.
