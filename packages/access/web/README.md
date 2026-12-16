# @inventory/access-web

Display an organization’s members and manage access in the browser.

## Use

```ts
import * as PeoplePage from "@inventory/access-web/People/PeoplePage.screen"
```

## Boundaries

A hidden control cannot enforce a permission. The server checks every change.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/People/PeoplePage.screen.tsx)
- [UI kit](../../../docs/kit.md)
