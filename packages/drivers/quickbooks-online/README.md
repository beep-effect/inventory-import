# @beep/quickbooks-online

Connect to QuickBooks Online and handle OAuth renewal and typed API faults.

## Use

```ts
import * as OAuth from "@beep/quickbooks-online/OAuth"
```

## Boundaries

Supply credentials through the host. Keep company-specific accounting decisions outside the driver.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/QuickBooksOAuth.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
