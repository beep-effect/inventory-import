# @beep/openrouter

Request structured model answers and handle provider failures.

## Use

```ts
import * as OpenRouter from "@beep/openrouter/OpenRouter"
```

## Boundaries

Apply retry policy here. A malformed answer is a failure and must not trigger another attempt.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/OpenRouter.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)
