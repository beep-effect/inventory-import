# @inventory/usage-domain

Track the daily model allowance for one organization.

## Use

```ts
import * as Allowance from "@inventory/usage-domain/Allowance/Allowance.aggregate"
```

## Boundaries

The day changes at midnight UTC. The model Worker supplies durable storage.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Allowance/Allowance.aggregate.ts)
- [Architecture](../../../docs/architecture.md)
