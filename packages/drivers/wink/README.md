# @beep/wink

Tokenize, tag, vectorize and compare text with wink-nlp behind typed Effect services.

## Use

```ts
import * as Wink from "@beep/wink/Wink"
```

## Boundaries

Loads the wink English model in memory; the caller owns any corpus it keeps between runs.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Wink.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
