# @beep/vocabulary

Declare RDF vocabulary terms and check which predicates a projection may emit.

## Use

```ts
import * as Vocab from "@beep/vocabulary/Vocab"
```

## Boundaries

Register shared terms here. A projection chooses which facts to write.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Vocab.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
