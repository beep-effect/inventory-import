# @beep/doc-text

Extract the text of PDF and DOCX files in JavaScript, with unpdf and mammoth, for the file-processing capability

## Use

```ts
import { DocTextFileProcessingEngine } from "@beep/doc-text/DocText"
```

## Boundaries

The engine needs no external runtime and reads only the caller's in-memory bytes. A PDF is read from its text layer,
with no OCR. A DOCX reaches mammoth only after the archive was checked against the entry, size, XML node and depth
limits and the parts mammoth reads were repacked into a new archive. Every failure is a typed operation error.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/DocText.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
