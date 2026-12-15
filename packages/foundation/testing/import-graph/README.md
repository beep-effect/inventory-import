# @beep/import-graph

Read source imports in tests that enforce dependency boundaries.

## Use

```ts
import * as ImportGraph from "@beep/import-graph/ImportGraph"
```

## Boundaries

Use the graph to check static edges. Runtime behavior needs separate tests.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/ImportGraph.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
