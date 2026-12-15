# @beep/jsonl

Process newline-delimited JSON as records or a journal.

## Use

```ts
import * as Journal from "@beep/jsonl/Journal"
```

## Boundaries

Each line is a separate record. The consumer supplies the value schema and error policy.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Journal.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
