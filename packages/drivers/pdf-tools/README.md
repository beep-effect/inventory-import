# @beep/pdf-tools

Render SVG to PDF and PDF pages to PNG, read page text and words, measure ink and inspect PDF structure.

## Use

```ts
import * as PdfTools from "@beep/pdf-tools/PdfTools"
```

## Boundaries

Needs the rsvg-convert and pdftoppm binaries on the host. Keep imports out of `src/internal`.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/PdfTools.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
