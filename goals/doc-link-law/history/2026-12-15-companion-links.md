---
type: History
title: Compare companion destinations by declaration identity
description: The shared link comparison, diagnostic locations and focused fixtures for the first step of the companion law.
---

# Compare companion destinations by declaration identity

The [inventory](../../doc-link-inventory/SPEC.md) is complete. [Step 1](../PLAN.md) adds
[companionLinks](../../../packages/tooling/tool/cli/src/commands/Laws/DocCompanionLinks.rules.ts).
Call it with the inventory's directed record IDs and the API records after link resolution.
Each source and destination must have exactly one record. An absent or ambiguous endpoint
puts that direction in `deferred`. Callers must also carry forward the inventory's own
classification diagnostics, since an unknown relationship may have no direction yet.

A direction is covered when the leading link of a declaration's own see tag resolves to
the target ID and the tag passes the [existing purpose check](../../../packages/tooling/tool/cli/src/commands/Docs/DocBlock.rules.ts).
A display label can describe a link but cannot change its destination. A mention in another
tag's purpose, a signature, an example or inline prose cannot supply the direction.

A missing finding identifies the declaration file and range, the source and target IDs,
the direction, the qualified destination and the actual leading links with their resolutions.
The message suggests a tag and asks the author to explain the relationship. Repeated destinations
appear separately at the extra links. One valid tag covers the direction even when another
tag still fails DOC-9. The existing [link law](../../../packages/tooling/tool/cli/src/commands/Laws/DocLinks.check.ts)
continues to report those errors independently.

From the CLI package, `bun run test test/DocLaws.test.ts -t 'companion links|requires a purpose'`
passed seven focused tests. The [fixtures](../../../packages/tooling/tool/cli/test/DocLaws.test.ts)
use the TypeScript checker, block reader, inventory and link resolver. They cover reciprocal
and absent tags, a resolved sibling behind a misleading label, self-links, inline and fenced
mentions, unresolved references, missing purposes, repeats, reversed input order and
incomplete or ambiguous records.

Step 2 supplies the local and full-model callers. Step 3 compares missing directions by
the two record IDs. Moving a declaration changes the repair location without changing that key.
