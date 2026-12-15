# @beep/file-processing

Represent file artifacts and extraction results across runtimes.

## Use

```ts
import * as Artifact from "@beep/file-processing/Artifact/Artifact"
```

## Boundaries

Choose a concrete reader at the host boundary. An artifact alone does not establish trust in its contents.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Artifact/Artifact.schema.ts)
- [Reading files](../../../../docs/standards/reading-files.md)
