# @beep/hubspot

Submit HubSpot forms and upsert contacts over the HubSpot HTTP API.

## Use

```ts
import * as HubSpot from "@beep/hubspot/HubSpot"
```

## Boundaries

Calls the HubSpot API over the network with the configured credentials. Keep imports out of `src/internal`.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/HubSpot.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
