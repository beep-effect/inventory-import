# @beep/n3

Read Turtle into @beep/rdf datasets and write datasets back as Turtle, backed by N3.js.

## Use

```ts
import * as N3 from "@beep/n3/N3"
```

## Boundaries

Parsing and writing only; storage and querying of the dataset belong to the caller.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/N3.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
