# @beep/phoenix

Read spans and write annotations, datasets, experiments and prompts on a Phoenix server over its HTTP API.

## Use

```ts
import * as Phoenix from "@beep/phoenix/Phoenix"
```

## Boundaries

Calls the Phoenix API over the network at the configured address. Keep imports out of `src/internal`.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Phoenix.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
