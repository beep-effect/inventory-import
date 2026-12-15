# @beep/npm-spec

Classify npm dependency specifiers and resolve catalog references.

## Use

```ts
import * as DependencySpecifier from "@beep/npm-spec/DependencySpecifier"
```

## Boundaries

The caller provides catalog entries. Parsing a range does not select an installed version.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/DependencySpecifier.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
