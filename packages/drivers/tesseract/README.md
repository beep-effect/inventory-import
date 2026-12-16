# @beep/tesseract

Recognize page images with Tesseract OCR: words with confidence, installed language models and script detection.

## Use

```ts
import * as Tesseract from "@beep/tesseract/Tesseract"
```

## Boundaries

Needs the tesseract binary and its language models on the host. Keep imports out of `src/internal`.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Tesseract.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
