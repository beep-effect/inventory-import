# @beep/workflow

Validate a workflow definition before applying transitions to a snapshot.

## Use

```ts
import * as WorkflowDefinition from "@beep/workflow/WorkflowDefinition"
```

## Boundaries

Definitions refer to named guards and actions. The host supplies their implementations.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/WorkflowDefinition.schema.ts)
- [Package conventions](../../../../docs/standards/new-packages.md)
