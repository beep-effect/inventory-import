---
type: Decision
title: "A cell edit of UoM says what the row's quantities will read before it saves"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "It edits, and says what the quantities will read"
  - "It edits with nothing said"
  - "UoM does not edit in a cell after all"
recommended: "It edits, and says what the quantities will read"
answer: "It edits, and says what the quantities will read"
---

# A cell edit of UoM says what the row's quantities will read before it saves

**Question.** UoM edits in a cell of the new Items table. Changing an item's UoM from BX to EA leaves Qty on hand
and Reorder point as they are (2,455 BX becomes 2,455 EA): the numbers stay and what they mean changes. How should
a cell edit of UoM go?

**Answer.** I chose that it edits and says what the quantities will read. The agent recommended the same. Before
the pick saves, the list of units says what the row's quantities will read ("Qty on hand will read 2,455 EA;
Reorder point 312 EA"), and Escape still leaves without saving.

**Rationale.** Nothing changes without a word. Saving with nothing said would change what two other cells mean
while the person looks at a third. Taking UoM out of the cells would keep a unit change in the form only.

**Reversal.** A new decision that drops the line or takes UoM out of the cells; it is one override on the UoM
column.
