# @beep/span-tests

Record every attribute written to a span, for tests that check what a span carries and what it keeps off.

## Use

```ts
import * as RecordingTracer from "@beep/span-tests/RecordingTracer"
```

## Boundaries

For tests only; a package lists it under devDependencies.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/RecordingTracer.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
