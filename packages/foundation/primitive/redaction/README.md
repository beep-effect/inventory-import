# @beep/redaction

Remove known secrets and high-entropy credentials from captured data.

## Use

```ts
import * as Redaction from "@beep/redaction/Redaction"
```

## Boundaries

Apply redaction before persistence. Pattern matching cannot certify arbitrary output as safe.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Redaction.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
