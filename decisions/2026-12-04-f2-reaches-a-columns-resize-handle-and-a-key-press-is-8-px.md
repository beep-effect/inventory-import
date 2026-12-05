---
type: Decision
title: "F2 on a heading reaches its resize handle, and a key press changes the width by 8 px"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "F2, 8 px a press"
  - "'Resize' in the menu"
  - "Each handle a Tab stop"
recommended: "F2, 8 px a press"
answer: "F2, 8 px a press"
---

# F2 on a heading reaches its resize handle, and a key press changes the width by 8 px

**Question.** The new table is one Tab stop and Enter on a heading opens its menu. How does a keyboard reach a
column's resize handle?

**Answer.** I chose F2. The agent recommended the same. F2 on a heading goes to its handle; Left and Right change
the width by 8 px a press, Enter resets it to the defined width, and Escape or F2 returns to the heading.

**Rationale.** F2 is the usual key for entering a cell in a data grid, and it adds no Tab stops and no menu entry.
A Resize entry in the menu is easier to find but adds a line to every menu and leaves plain headings needing F2
anyway. A Tab stop for each handle adds up to fifteen stops.

**Reversal.** A new decision with another key or step; it is two rules (`resizeKey`, `widthStep`).
