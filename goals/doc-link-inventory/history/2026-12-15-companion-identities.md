---
type: History
title: Companion identities across exports
description: How the checker links renamed exports to defining records and reports incomplete evidence in inventory step 2.
---

# Companion identities across exports

[Step 2](../PLAN.md) adds [companionInventory](../../../packages/tooling/tool/cli/src/commands/Docs/DocCompanions.rules.ts).
Pass the source files and their folded API records from one TypeScript checker together. The reader
orders the files by compiler path and visits each resolved symbol once. Multiple aliases and cyclic
barrels converge on the same declaration. A schema inside a namespace keeps the qualified record
IDs from its defining module.

The reader checks the source file, both declaration offsets, record identity and parent. Two files
with the same local names can each own their own pair. A duplicate ID, an absent record or
multiple input declarations leave an explicit diagnostic. Conflicting wildcard exports also produce
a diagnostic even if the checker returns the first target. Explicit exports settle that conflict.

The opt-in [single-file read](../../../packages/tooling/tool/cli/src/commands/Docs/DocSource.rules.ts)
keeps companion diagnostics separate from block diagnostics. The file and offsets identify the
declaration that needs attention, which may be outside the barrel. A missing target, unknown
schema type or missing base class is a reason to inspect the compiler inputs before treating a
symbol as standalone.

## Evidence

From `packages/tooling/tool/cli`, `bun run check` and `bun run lint` passed.

- `bun run test test/DocCompanions.test.ts test/DocBlock.test.ts test/DocLaws.test.ts test/DocExtract.test.ts`
  passed 49 tests. The [companion fixtures](../../../packages/tooling/tool/cli/test/DocCompanions.test.ts)
  include a renamed import exported twice, a cycle, competing stars, explicit selection, nested
  owners, file-order reversal and missing inputs. The omitted-source test checks the exact text at
  both reported ranges.
- `bun run test:slow test/DocCompanions.slow.test.ts` passed against the real access domain.

## Handoff

Step 3 owns the workspace command. Group source records by compiler program before calling the
batch reader. Reconcile IDs across programs, convert compiler paths to repository-relative paths
and include unresolved diagnostics in the report. This step leaves enforcement off.
