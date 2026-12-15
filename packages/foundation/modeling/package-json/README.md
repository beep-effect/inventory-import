# @beep/package-json

Decode a package manifest and inspect its typed fields.

## Use

```ts
import * as Package from "@beep/package-json/Package"
```

## Boundaries

Keep workspace-specific dependency policy separate from the manifest format.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Package.schema.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
