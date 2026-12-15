# @beep/github-reporting

Build GitHub check output and update managed Markdown sections.

## Use

```ts
import * as CheckDocument from "@beep/github-reporting/CheckDocument"
```

## Boundaries

The caller owns GitHub credentials and publication. Preserve text outside managed sections.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/CheckDocument.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
