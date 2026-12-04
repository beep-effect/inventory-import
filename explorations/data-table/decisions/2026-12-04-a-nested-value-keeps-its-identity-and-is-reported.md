---
type: Decision
title: "A value nested in a list or a group keeps its value type's identity, and its column is reported, not drawn"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Keep the identity, report the column"
  - "Draw nested values through the kit now"
  - "Refuse nested value types for now"
recommended: "Keep the identity, report the column"
answer: "Keep the identity, report the column"
---

Question: how does the table treat a value nested inside a list or a group of fields? `StoredItem`'s vendors is a
list of groups, each with its own unit cost, and the unit cost is a named value type.

Answer: the metadata keeps the nested value type's identity (on a struct's field and on an array's element). A
table that names such a column is told so, as a column problem, and no cell draws it as a bare count. Vendors is
not on the experiment's screen.

Rationale: the adapter says what it knows and loses nothing, and a person is never shown a list of groups as "3
items" without a word. How a nested value is drawn decides the props of the list and group cells, which is settled
with the rest of the cells in slice 5. Rejected: drawing each element and field through the three levels now,
which adds recursion to the resolution before filtering and totals exist; refusing a list of groups and a nested
value type until slice 5, which makes `StoredItem` need vendors left out by name as well as stocking.

Reverse: the list and group cells resolve their elements through the kit, and the column problem goes.
