# @beep/nlp-processing

Compose text-processing services behind a shared backend contract.

## Use

```ts
import * as NLPBackend from "@beep/nlp-processing/Backend/NLPBackend"
```

## Boundaries

Choose a concrete NLP provider in the application that runs the graph.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Backend/NLPBackend.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
