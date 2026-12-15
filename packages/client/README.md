# @inventory/client

Bind browser requests and optimistic updates to an API client.

## Use

```ts
import * as Api from "@inventory/client/Api.atoms"
```

## Boundaries

The client rolls back failed writes. Each context owns its request and response contracts.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Api.atoms.ts)
- [Architecture](../../docs/architecture.md)
