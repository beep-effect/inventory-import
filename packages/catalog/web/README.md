# @inventory/catalog-web

Show the import flow from file selection through results in the browser.

## Use

```ts
import * as ImportPage from "@inventory/catalog-web/Import/ImportPage.screen"
```

## Boundaries

The screen collects decisions. The server validates them and owns the stored result.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Import/ImportPage.screen.tsx)
- [UI kit](../../../docs/kit.md)
