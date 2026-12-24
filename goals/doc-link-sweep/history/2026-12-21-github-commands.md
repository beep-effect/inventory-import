---
type: History
title: Follow a workflow command from the log to its annotation
description: Two readers examined 45 items in the GitHub commands package, including the helpers that model the runner in tests.
---

# Follow a workflow command from the log to its annotation

On December 21 two independent readers checked [GitHub commands](../../../packages/foundation/modeling/github-commands).
The 13 module records and all 45 subjects matched between the workspace inventories at
`fd11af8f56` and `a04ec2c364`. The subjects include the exempt Vitest default export.

I changed 20 blocks. Both readers wanted the reciprocal links between
[AnnotationProperties and its encoded form](../../../packages/foundation/modeling/github-commands/src/WorkflowCommand.ts).
The three annotation helpers point to the plain object a caller can supply.
The two grouping commands link to each other. The [neutralizer](../../../packages/foundation/modeling/github-commands/src/CommandNeutralizer.ts)
now points to the renderer for intentional commands and connects its separate-line and joined-text operations.

Where the readers differed, I linked the shared signature to its input and the identity declaration
to its constructor and result. I left the identity test introduction alone because it describes
the package resolution check. The runner helpers connect the single-line predicate to the whole log.
The whitespace helper already explains its one job.

All 38 package tests, lint and type checking passed. Removing JSDoc left identical source bytes in
all five edited files. The package inventory found no missing companion direction. It resolved
19 links locally. The workspace inventory resolved all 21, including the constructor and
composer type in `@beep/identity`. Comparing the block identifiers with the original inventory
accounted for all 45 subjects, including 25 unchanged items. The four workspace diagnostics
were unchanged.

The workspace inventory had SHA-256
`fde024c409e2937069517b895df9cfecd2059d3e4e1b28b6d7b20bfd7f4578ab`.

## Merge queue correction

In [run 50935310195](https://github.com/beep-effect/inventory-import/actions/runs/50935310195)
the TypeScript probe found that neither module has the other command in scope.
The earlier inventory resolved both by name. I kept those two mentions as code
and removed the links. The schema and encoded type still link in both directions.
