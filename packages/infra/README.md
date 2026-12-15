# @beep/infra

Plan the resources that an inventory environment needs before deployment.

## Use

```ts
import * as StagePlan from "@beep/infra/StagePlan"
```

## Boundaries

The stage determines which resources belong together. Reading a plan does not deploy it.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/StagePlan.rules.ts)
- [Architecture](../../docs/architecture.md)
