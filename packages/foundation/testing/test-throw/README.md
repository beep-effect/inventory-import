# @beep/test-throw

Make a test double throw the same error as a platform API.

## Use

```ts
import { throwInTest } from "@beep/test-throw"
```

## Boundaries

Reserve this helper for tests. Production failures belong in the Effect error channel.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/throwInTest.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
