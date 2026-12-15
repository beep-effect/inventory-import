# @inventory/review

Build an editable review where people can accept proposals or undo a row decision.

## Use

```ts
import * as Act from "@inventory/review/Draft/Act.rules"
```

## Boundaries

The caller supplies rows, columns and reasons. Catalog-specific decisions belong in the catalog domain.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Draft/Act.rules.ts)
- [UI kit](../../docs/kit.md)
