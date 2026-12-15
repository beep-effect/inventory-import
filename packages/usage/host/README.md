# @outside-grade/usage-host

Use this package to serve the model-call allowance using the app's D1 binding.

## Use

Import `UsageLive` from `@outside-grade/usage-host/Usage.host` and provide the
app's SQL client.

## Boundaries

The conditional insert counts only the organization's reservations at or
after the cutoff. It uses the existing `modelCall` table and keeps its `view`
and `check` values so reservations recorded before this package still count.

## Verify

Run `bun run test -- test/server/Assistant.slow.test.ts` from the repository root.
The D1-backed test exercises the shared allowance across the table assistant
and the key check.

## Related docs

- [Service contract](../contract/README.md)
- [Usage policy](../domain/README.md)
