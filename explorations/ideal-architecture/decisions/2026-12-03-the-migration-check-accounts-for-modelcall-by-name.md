---
type: Decision
title: "The migration check accounts for modelCall by name until it is removed"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "Account for it by name"
  - "Declare it until removal"
recommended: "Account for it by name"
answer: "Account for it by name"
---

Raised by [goals/drizzle](../../../goals/drizzle/PLAN.md), step 8. `db make-migrations --check` compares the declared
tables with a database built from the migrations. One stored table has no declaration: usage's `modelCall`, which
nothing reads and which alchemy-domain-uptake's move 7 removes. I was asked by dialog, with the recommended option
first. I chose it; the agent recommended the same.

- Question: how does the check treat `modelCall` until that removal lands?
- Answer: "Account for it by name". The check lists `modelCall` as a named, undeclared table with its reason and the
  goal that removes it, as it does the FTS table. The exception is deleted in the change that carries the removal
  migration.
- Rationale: a table file, and perhaps a package, for a table about to go is work nobody reads.
- Rejected: "Declare it until removal" (it would close the goal's "every stored table but the FTS one is declared"
  line now; that line stays open until the removal instead).
- No stored data is touched.
- Reverse: add a `modelCall.table.ts` and drop the name from the check's list.
