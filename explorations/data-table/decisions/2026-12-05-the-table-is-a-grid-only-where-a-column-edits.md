---
type: Decision
title: "The table is an ARIA grid only where a column edits"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/data-table#3
options:
  - "Grid only where a column edits"
  - "Always a plain table"
  - "Decide in the Items goal"
recommended: "Grid only where a column edits"
answer: "Grid only where a column edits"
---

Question: the new table moves into `@inventory/data-table` with its editing code. It is a plain table with arrow
keys, not an ARIA grid ([decision](2026-12-04-a-plain-table-with-arrow-keys-not-a-grid.md)), chosen while no cell
edited and to be asked again once cells edit. In this goal People, Result and Match read only; Items, in the next
goal, edits. Is the table marked as an ARIA grid?

Answer: `role="grid"` is set only when the table's definition marks a column to edit. A table whose columns all read
only stays a plain table. "I chose; the agent recommended the same."

Rationale: a screen reader keeps its table commands and browse mode on the three read-only lists of this goal, and a
table whose cells edit takes focus mode, so typing into a cell does not meet the reader's single-letter shortcuts.
Items becomes a grid by itself when its cells edit, with no new decision. Rejected: always a plain table, which leaves
browse mode over editing cells; deciding in the Items goal, which gives the same result now and leaves the question
open.

Reverse: a new decision; the role is one condition on the table's element in the table package.
