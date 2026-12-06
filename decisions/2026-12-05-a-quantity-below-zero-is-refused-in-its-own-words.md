---
type: Decision
title: "A quantity below zero is refused in its own words"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Fix all three"
  - "Fix 2 and 3, keep Items' sentence"
  - "Record them, fix later"
recommended: "Fix all three"
answer: "Fix all three"
---

# A quantity below zero is refused in its own words

**Question.** A checker found three faults in editing a cell: Qty on hand "-5" was refused as "not a whole number",
Items' form sentence, which is untrue for -5; the line under the toolbar kept a refusal after Escape and the conflict
sentence after taking the other value; the Unit cost line wrote money without the "$" its cell shows. Fix all three
in this slice?

**Answer.** I chose to fix all three. The agent recommended the same. A quantity below zero reads "Qty on hand cannot
be below 0."; the line clears on Escape and after the other value is taken; the line writes money as its cell does.

**Rationale.** A refusal names what is wrong with the value typed. The line says what happened last, and a value
reads the same in its cell and on the line.

**Rejected.** Keeping Items' sentence word for word for -5, and opening the pull request with the faults listed.

**Reversal.** A new decision with other words; only the experiment's words file changes.
