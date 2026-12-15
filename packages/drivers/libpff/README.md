# @beep/libpff

Export a PST archive through pffexport into deterministic EML files and JSON Lines message records.

## Use

```ts
import * as Libpff from "@beep/libpff/Libpff"
```

## Boundaries

Needs the pffexport binary on the host; without it the live tests are skipped and the service fails with a typed error.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Libpff.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
