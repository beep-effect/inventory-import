# @beep/exiftool

Read a file's tags with ExifTool, write tag assignments through a staged copy and embed QA provenance as XMP tags.

## Use

```ts
import * as Exiftool from "@beep/exiftool/Exiftool"
```

## Boundaries

Needs the exiftool binary on the host; the tests drive a scripted child process and the live test is skipped without it.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Exiftool.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
