# @inventory/usage-contract

Describe a metered model call and the allowance shared across contexts.

## Use

```ts
import * as ModelCall from "@inventory/usage-contract/Allowance/ModelCall.payload"
```

## Boundaries

Callers supply the purpose. The usage domain owns the daily balance.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/Allowance/ModelCall.payload.ts)
- [Architecture](../../../docs/architecture.md)
