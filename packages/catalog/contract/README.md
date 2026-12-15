# @inventory/catalog-contract

Describe the requests a client can make about items and imports.

## Use

```ts
import * as Catalog from "@inventory/catalog-contract/Catalog.contract"
```

## Boundaries

Keep persistence and handlers behind this contract. A valid request still needs domain checks.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Catalog.contract.ts)
- [Architecture](../../../docs/architecture.md)
