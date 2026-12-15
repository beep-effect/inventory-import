---
type: History
title: Direct schema companions in one module
description: The source reader identifies both expected directions for the account schemas before looking at written tags.
---

# Direct schema companions

[Step 1](../PLAN.md) adds an opt-in read to the existing documentation source reader.
The checker distinguishes a schema class from a regular class. Declaration ranges connect its
symbol and exported member to their canonical IDs after the documentation model folds twins.
The relation is independent of written tags. Ordinary reads leave collection off.

From `packages/tooling/tool/cli`, the following checks passed.

- `bun run check` checked the package and its tests.
- `bun run test test/DocCompanions.test.ts test/DocBlock.test.ts test/DocLaws.test.ts test/DocExtract.test.ts`
  passed 39 tests. The new fixtures cover a type alias, interface, two owners, wrong written
  target, ordinary class, absent member, nested member and value with the same name.
- `bun run test:slow test/DocCompanions.slow.test.ts` passed on the actual access-domain project.
  It found both directions for each of `MemoryAccount` and `SeedAccount` in the same module.

This slice handles direct exports in one source file. It does not certify a missing pair as a
standalone symbol. Step 2 must distinguish unknowns from genuine absences and reconcile aliases
and re-exports before the workspace command can report totals.
