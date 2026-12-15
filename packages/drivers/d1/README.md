# @beep/d1

Run schema-checked SQL and atomic batches against Cloudflare D1.

## Use

```ts
import * as D1 from "@beep/d1/D1"
```

## Boundaries

Use the in-memory database in tests and supply a Worker binding in the deployed host.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/D1.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
