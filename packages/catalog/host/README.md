# @inventory/catalog-host

Wire the catalog domain to Cloudflare storage and HTTP handlers.

## Use

```ts
import * as Host from "@inventory/catalog-host/Host"
```

## Boundaries

Keep row decisions in the domain. This layer translates between ports and deployed services.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Catalog.host.ts)
- [Architecture](../../../docs/architecture.md)
