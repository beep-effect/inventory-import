---
type: Decision
title: "A definition-pinned column stays fixed"
date: 2026-12-10
state: answered
decides: goals/data-table#7
chose: orchestrator
asked: delegated
options:
  - "Keep as built: a definition-pinned column offers no Pin/Unpin/Move and no column moves past it."
  - "Allow users to unpin or move definition-pinned columns."
recommended: "Keep as built: a definition-pinned column offers no Pin/Unpin/Move and no column moves past it."
answer: "Keep as built: a definition-pinned column offers no Pin/Unpin/Move and no column moves past it."
---

# A definition-pinned column stays fixed

In `TableView.rules.ts`, `heldByDefinition` keeps any column pinned by the table's definition fixed in place: its
heading offers no Pin, Unpin, or Move action, and no other column may move past it. People meets this rule directly
because `PeopleRow` pins `name` and `email` to the start.

The orchestrator, to whom Benjamin delegated decisions while away, chose to keep definition-pinned columns fixed.

Rejected: allowing users to unpin or reorder definition-pinned columns, which would let a view lose the identifying
columns the table's design anchors at the start or end.

To reverse: allow `unpinColumn`, `moveColumn`, and `reorderColumns` in `TableView.rules.ts` to move definition-pinned
columns, in a new decision that supersedes this one.
