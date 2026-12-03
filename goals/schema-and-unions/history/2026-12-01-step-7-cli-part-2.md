---
type: History
title: "Step 7, part 2: the CLI's unions and the parser's nodes"
description: What part 2 of the CLI's lane landed (the specifier and dependency unions, the node value reader), which census lines it settled, and which internal clusters wait for their places.
from: goals/schema-and-unions
---

# Step 7, part 2, 2026-12-01

**The unions** (`packages/tooling/tool/cli/src/Specifier.schema.ts`, tests in `test/SpecifierSchemas.test.ts`):

| Cluster | Schema | What it reads |
| --- | --- | --- |
| C05 | `ModuleSpecifier` into `ModuleSpecifierParts` | a relative path, a runtime's built-in (`BuiltinScheme`), an alias (`#`, `@/`, `~/`), a package with its subpath (the name rule of `Boundaries.check.ts`), or anything else; a leading `!` and a `?query` are not part of the path |
| C07 | `DependencySpec` into `DependencySpecParts` | a workspace or catalog reference, one version with its lead (`VersionLead`), a package on disk (`file:`, `link:`, `./`), an address, or anything else |

Each member keeps the text as written, and encoding gives it back. The full `unions:check` was run after they were
added: none of their kind words makes an existing comparison a place.

**The parser's nodes (C03).** The orchestrator's answer
([decision](../../../explorations/ideal-architecture/decisions/2026-12-01-the-clis-laws-read-parser-nodes-through-oxcs-types.md)):
the laws read nodes through oxc's own types, and no schema declares the node words. `stringValueOf` in
`internal/tryCode.ts` reads a node's text value through a schema, and `sourceOf` and `specifierName`, copied in
`atomBuildsCode.ts` and `atomNamesCode.ts`, are shared there. Census lines 238 and 240 are `moved`; the other 20
lines of C03 that read the parser are `kept` with the decision's reason. Line 294 is filed under C03 but is the
reference law's own union of five kinds, not a parser read: it stays `open` for its part.

**Waiting for their places**: C02 (each law's ledger cases), C06 (each manifest's fields) and C08 (each command's
mode flags) are shape changes of the callers' own schemas, not one shared schema, so each moves with its places in
the parts that follow, and the C05 and C07 callers move onto the unions there.
