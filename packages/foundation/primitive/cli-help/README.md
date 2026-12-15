# @beep/cli-help

Inspect an Effect CLI command tree to generate help and check coverage.

## Use

```ts
import * as Walk from "@beep/cli-help/Walk"
```

## Boundaries

The owning CLI defines flags and behavior. Walking the tree reads its declarations.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Walk.rules.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
