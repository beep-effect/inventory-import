# @beep/m365

Microsoft Graph v1.0 driver: a delegated read lane, and an app-only lane with mailbox write verbs.

## Use

```ts
import * as M365 from "@beep/m365/M365"
```

## Boundaries

Calls Microsoft Graph over the network; authentication goes through MSAL in `M365Auth`. Keep imports out of `src/internal`.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/M365.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
