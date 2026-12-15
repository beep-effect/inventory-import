# @inventory/knowledge-contract

Validate claims about goal steps and name the outcomes of review.

## Use

```ts
import { WorkItemRef } from "@inventory/knowledge-contract/values/WorkItemRef.value"

const step = WorkItemRef.make("goals/ui-grammar#12")
```

## Boundaries

The contract exports identifiers, values and review catalogs. Keep review actions in the domain.

## Verify

Run `bun run check` here to type-check the source and tests.

## Related docs

- [Package conventions](../../../docs/standards/new-packages.md)
