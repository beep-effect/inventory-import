# @beep/schema-tests

Share the schema round-trip property and a deliberately ill-typed value among the tests of every package.

## Use

```ts
import * as RoundTrips from "@beep/schema-tests/RoundTrips"
```

## Boundaries

For tests only; a package lists it under devDependencies.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/RoundTrips.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
