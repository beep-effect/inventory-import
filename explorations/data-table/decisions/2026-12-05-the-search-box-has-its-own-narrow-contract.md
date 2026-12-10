---
type: Decision
title: "The new table's search box has its own narrow contract"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: goals/data-table#3
options:
  - "Its own box, narrow contract"
  - "Change TableSearch itself"
  - "Keep the stand-in"
recommended: "Its own box, narrow contract"
answer: "Its own box, narrow contract"
---

Question: the new table's search box is the design system's `TableSearch`, which takes a TanStack table; the
experiment feeds it a stand-in shaped like one (`primitives/Search.runtime.ts`), although the goal puts no TanStack
under the new table. Items still uses `TableSearch`, and this goal does not touch Items. What contract does the new
table's search box have?

Answer: `@inventory/data-table` has its own search primitive that takes only the text and its change, drawn from the
same input components so it looks the same. The TanStack-shaped stand-in goes. `TableSearch` stays as it is for Items
until Items moves. "I chose; the agent recommended the same."

Rationale: the new table keeps no seam shaped like TanStack, and the old box is left alone for the page this goal
does not touch. Rejected: changing `TableSearch` itself, which edits a component Items imports and starts the next
goal's work here; keeping the stand-in, which leaves a TanStack-shaped seam under the new table.

Reverse: a new decision; when Items moves, its search can take the new primitive and `TableSearch` can go.
