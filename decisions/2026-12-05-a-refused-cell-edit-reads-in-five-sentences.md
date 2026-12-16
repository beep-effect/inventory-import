---
type: Decision
title: "A refused cell edit reads in five sentences, in Items' pattern"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Keep them as written"
  - "I'll reword them"
recommended: "Keep them as written"
answer: "Keep them as written"
---

# A refused cell edit reads in five sentences, in Items' pattern

**Question.** Editing a value in its cell needs sentences for the line under the toolbar when a typed value is
refused, and Items has none of them. The builder wrote five in Items' pattern (the column, what is wrong, what to
do). Keep them?

**Answer.** I chose to keep them as written. The agent recommended the same:

- "<Column> is empty. It needs a value."
- "<Column> is not one of its values. Pick one from the list."
- "<Column> is not a text."
- "<Column> does not change here."
- "<Column> cannot hold <value>."

**Rationale.** They read as Items' own sentences do, and they are set once in the experiment's words file, so a
later change is one edit.

**Reversal.** A new decision with other words; only the words file changes.
