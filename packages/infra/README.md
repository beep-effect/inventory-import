# @beep/infra

Plan the resources that an inventory environment needs before deployment.

## Use

```ts
import * as StagePlan from "@beep/infra/StagePlan"
```

## Boundaries

The stage determines which resources belong together. Reading a plan does not deploy it.

No deployment is made until further notice ([standing rules](../../AGENTS.md#standing-rules)): each stack that can reach
an account refuses. The local stack still runs: from the repository root, `bun run --cwd . beep infra dev`.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/StagePlan.rules.ts)
- [Architecture](../../docs/architecture.md)
