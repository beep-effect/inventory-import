---
type: Decision
title: "A value that is not its column's own is said in its cell and read as blank"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Say it in the cell; treat as blank"
  - "Say it above the table too"
  - "Refuse the table"
recommended: "Say it in the cell; treat as blank"
answer: "Say it in the cell; treat as blank"
---

# A value that is not its column's own is said in its cell and read as blank

**Question.** If a source hands the table a row whose value fails its column's type (21.5 in a whole-number
column), the cell says so and filters and sorting read the value as blank: no condition matches it, it sorts last
and "is empty" keeps it. No row of the Items sample is like this, since its rows are checked when stored. What
should the table do with such a value?

**Answer.** I chose to say it in the cell and treat it as blank. The agent recommended the same. It is as built.

**Rationale.** The row stays visible and counted, the cell names the problem, and no filter or total reads a
number that is not one. A line above the table as well would say more for a case that cannot reach the Items
table. Refusing the table would let one bad row hide every good one.

**Reversal.** A new decision that marks such rows apart or refuses them; it is one predicate, `isBlankFor`.
