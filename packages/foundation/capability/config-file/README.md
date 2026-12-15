# @beep/config-file

Load a configuration file through a resolver and decode it against a schema.

## Use

```ts
import * as ConfigFile from "@beep/config-file/ConfigFile"
```

## Boundaries

The caller defines the schema and migration rules. Resolution order determines which source wins.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/ConfigFile.schema.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
