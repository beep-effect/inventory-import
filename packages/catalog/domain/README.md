# @inventory/catalog-domain

Decide how an import moves from a staged file to reviewed inventory.

## Use

```ts
import * as Import from "@inventory/catalog-domain/Import/Import.aggregate"
```

## Boundaries

Use ports for persistence and model calls. SQL and HTTP belong in the host.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Import/Import.aggregate.ts)
- [Architecture](../../../docs/architecture.md)
