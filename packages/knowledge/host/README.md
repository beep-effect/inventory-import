# @inventory/knowledge-host

Use when the knowledge model runs on Cloudflare: its projection rows on D1, and what the model Worker hosts it with.

## Use

The model Worker builds the knowledge model's two projection ports on D1 from these layers; the migrations read the
two tables.

```ts
import { ProposalRowsD1 } from "@inventory/knowledge-host/ProposalRowsD1"
import { VersionRowsD1 } from "@inventory/knowledge-host/VersionRowsD1"
```

Agents run this package's CLI from the repository's root. [Proposing what a goal step waits
on](../../../docs/knowledge-proposals.md) says when and how.

## Boundaries

The two adapters and the two tables are exported. Keep imports out of `src/internal`.

## Verify

Run `bun run check` here to type-check the source and tests.

## Related docs

- [Package conventions](../../../docs/standards/new-packages.md)
