# @beep/spdx

Decode SPDX license expressions and exceptions.

## Use

```ts
import * as SpdxExpression from "@beep/spdx/SpdxExpression"
```

## Boundaries

Parsing checks expression syntax. The caller supplies the license policy.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/SpdxExpression.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
