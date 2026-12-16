---
type: Decision
title: "The new table's editors are the DataGrid's, carried over and corrected"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Carry the DataGrid's editors over, corrected"
  - "Build a second set from the installed parts"
recommended: "Carry the DataGrid's editors over, corrected"
answer: "Carry the DataGrid's editors over, corrected"
---

Question: the spreadsheet-style `DataGrid` in the UI package has cell editors (text, number, select, date) that
people use on other screens. The experiment may not edit `packages/`, and those editors are tied to TanStack Table,
read a number with `Number(value)` and use a raw input
([report 11](../research/11-editing-in-a-cell.md)). Where do the new table's editors come from?

Answer: the `DataGrid`'s editors, carried into the experiment as today's table parts were, and corrected: the
TanStack props replaced, numbers read from their digits, the installed `Input` in place of the raw one. Its yes or
no cell is left out, since a single click toggles it and
[editing starts with Enter, F2 or a double-click](../../../decisions/2026-12-04-editing-a-cell-starts-with-enter-f2-or-a-double-click.md).
"I chose; the agent recommended the same."

Rationale: the same look and the same way of leaving an editor as the grid people already know, and no second
design to keep alike. Rejected: a second set built from `Input`, `Select` and `Calendar` for this table.

Reverse: a new decision that builds the table its own editors; they are the files carried into the experiment's
`primitives/`.
