Closes #135.

Adds `fast-check` as a dev dependency (with the `pnpm-lock.yaml` update) and `tests/property.test.ts` with property-based tests for the money-moving paths:

- `parseUsdcAmount` / `formatUsdcAmount` round-trip for valid decimal amounts, and leading-zero amounts format canonically.
- `toRawAmount` / `fromRawAmount` and `convertPrecision` between 6 and 7 decimals never create or destroy value beyond the documented truncation rule.
- Stellar and EVM address encoding round-trips, and malformed addresses are rejected.
- `encodeStellarForwardHook` / `decodeStellarForwardHook` and `decodeCctpBurnBody` / `decodeCctpMessage` round-trip and reject malformed input.

`tests/helpers/property.ts` holds a `PARABOLA_PROPERTY_RUNS` knob for the default 100 runs per property.

Verification: full suite (`vitest run`) — 44 test files, 516 tests passed, including 24 new tests in `tests/property.test.ts`, network off.

Written with model assistance; reviewed before sending.
