---
type: Decision
title: "A text filter's less-than and greater-than use the sort's collator"
date: 2026-12-10
state: answered
decides: goals/data-table#7
chose: orchestrator
asked: delegated
options:
  - "Keep using the sort's collator (locale-aware, agrees with sort order)."
  - "Switch to code-point order."
recommended: "Keep using the sort's collator (locale-aware, agrees with sort order)."
answer: "Keep using the sort's collator (locale-aware, agrees with sort order)."
---

# A text filter's less-than and greater-than use the sort's collator

A text column's `<`, `<=`, `>`, and `>=` filter comparisons in `Evaluate.rules.ts` compare strings with the same
locale-aware collator the table uses to sort text columns. People (`name`, `email`), Result (`name`, `reason`, `sku`),
and Match (`field`, `fileColumn`, `examples`) all expose non-listed text columns in the Filter menu.

The orchestrator, to whom Benjamin delegated decisions while away, chose to keep using the sort's collator.

Rejected: switching `<` and `>` to raw code-point order, which would disagree with the column's own sort order for
case and accents.

To reverse: replace the collator comparison in `Evaluate.rules.ts` with code-point comparison, in a new decision that
supersedes this one.
