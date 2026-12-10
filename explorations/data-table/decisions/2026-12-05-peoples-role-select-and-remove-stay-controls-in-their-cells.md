---
type: Decision
title: "People's role select and Remove stay controls in their cells"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/data-table#4
options:
  - "Keep both as controls in cells"
  - "Move them to a row menu"
  - "Read only for now"
recommended: "Keep both as controls in cells"
answer: "Keep both as controls in cells"
---

Question: People moves onto the new table, which has no cell that holds a control, and People reads only (no cell
editor). Today an admin sees a role select in each person's Role column and a Remove button, which asks first, on each
row; People's tests check both ([report 09](../research/09-parity-checklist.md), C10). What happens to them?

Answer: both stay as controls in their cells. A People cell draws the role select, and a column only admins see holds
Remove. They are controls, not the table's cell editor, so Enter, F2 and a double-click open nothing and the table
stays a plain table. The table package lets Tab reach a control inside a cell, since the table is one Tab stop. "I
chose; the agent recommended the same."

Rationale: admins keep what they can do today, and People's tests stay as strict. Rejected: a row menu, a new design
and a new place to find the actions; reading only, a regression.

Reverse: a new decision.
