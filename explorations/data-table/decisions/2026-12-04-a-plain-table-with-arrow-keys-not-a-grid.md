---
type: Decision
title: "The table stays a plain table with arrow keys added, not an ARIA grid"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Plain table, arrows"
  - "role=\"grid\""
  - "Plain table, no arrows"
recommended: "Plain table, arrows"
answer: "Plain table, arrows"
---

Question: the new table has one Tab stop, and the arrow keys, Home, End, Page Up and Page Down move cell by cell.
Does it stay a plain table for a screen reader, or is it marked as an ARIA grid?

Answer: a plain table with the arrows added. The table keeps its table semantics, with no `role="grid"`; the keys
are handled on the scrolling region and focus moves between the cells. "I chose; the agent recommended the same."

Rationale: the cells are read-only today, so a screen reader keeps its table commands and its browse mode, and a
keyboard user still moves by arrows through one Tab stop where there were fifteen. Rejected: `role="grid"`, which
puts a screen reader into focus mode on a table nobody edits; no arrow movement, which goes back to fifteen Tab
stops.

Reverse: a new decision when cells are edited in place; it is one attribute on the table
(`primitives/DataTable.component.tsx`).
