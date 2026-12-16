# @beep/managed-section

Replace a marked block in a file while preserving surrounding edits.

## Use

```ts
import * as SectionDocument from "@beep/managed-section/SectionDocument"
```

## Boundaries

Only the text between matching markers belongs to the generator.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/SectionDocument.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
