# @inventory/knowledge-domain

Review evidence and reconstruct what was known about a goal step at a given time.

## Use

```ts
import { Unpublished } from "@inventory/knowledge-domain/WorkItem/WorkItem.state"

const initial = Unpublished.make({})
```

## Boundaries

The domain keeps review notes on proposals and leaves them out of published versions. It has no storage or HTTP dependency.

## Verify

Run `bun run check` here to type-check the source and tests.

## Related docs

- [Package conventions](../../../docs/standards/new-packages.md)
