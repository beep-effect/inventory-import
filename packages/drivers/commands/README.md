# @beep/commands

Run external processes with typed failures, bounded and redacted output and retries of transient failures.

## Use

```ts
import * as Run from "@beep/commands/Run"
```

## Boundaries

Spawn through the platform's child-process layer; tests swap in the scripted spawner instead of a real process.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Run.schema.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
