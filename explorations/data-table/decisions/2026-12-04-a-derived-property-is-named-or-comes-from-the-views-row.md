---
type: Decision
title: "A derived value comes from the view's row, and a table adds one only by a registered name"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "From the view's row; a named derivation otherwise"
  - "Always from the view's row"
  - "Inline functions, as built"
recommended: "From the view's row; a named derivation otherwise"
answer: "From the view's row; a named derivation otherwise"
supersedes:
  - "explorations/data-table/decisions/2026-12-04-a-table-may-add-a-derived-property#the reader of a derived property written as a function in the table's definition"
---

Question: [a table may add a derived property](2026-12-04-a-table-may-add-a-derived-property.md), computed from the
row with a declared data type. Active and Discontinued are computed so in the browser from the stored item's
`stocking`, as today's Items cells do, by functions written in the table's definition.
[A table's definition is now a schema](2026-12-04-a-tables-definition-is-a-schema-with-the-builder-on-top.md), and
a function of the row cannot be stored as data. Where should such a value come from?

Answer: from the view's row, and by a named derivation otherwise. When Items moves to the table, its view's row
carries `isActive` and `discontinuedOn` as ordinary fields, so the table derives nothing there. A table may still
add a derived property with its declared data type, but its reader is registered under a name beside the kit and
the definition refers to it by that name. The experiment registers the two it has. "I chose; the agent recommended
the same."

Rationale: a fact about a row belongs with the row, where every reader of the view gets it; and what a screen must
still compute stays possible without putting a function into a definition that is data. Rejected: always from the
view's row (a screen could not add a computed column without changing the view, and derived properties would go);
inline functions as built (such a table can be neither stored nor defined by annotations).

Reverse: a new decision that lets a definition hold a function again, or that drops derived properties.
