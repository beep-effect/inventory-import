---
type: Decision
title: "A table may add a derived property, computed from the row, with a declared data type"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "A derived property"
  - "Display-only columns"
  - "Type the union in the adapter"
recommended: "A derived property"
answer: "A derived property"
superseded_by:
  - "explorations/data-table/decisions/2026-12-04-a-derived-property-is-named-or-comes-from-the-views-row#the reader of a derived property written as a function in the table's definition"
---

Question: today's Items table shows Active (Yes or No, filterable) and Discontinued (a day). Both are read from the
item's `stocking` field, a union of three shapes. The new table's adapter refuses to type such a field and leaves
it out by name ([refuse, naming the field](2026-12-04-refuse-naming-the-field.md)), so the derived table had
neither column ([report 09](../research/09-parity-checklist.md)). How do they come back?

Answer: a derived property. A table may add a property that is computed from the row and declares its data type:
Active as a Boolean, Discontinued as a day or Not set. A derived property is a property like any other once
declared: it sorts, filters, facets and totals by its data type, through the same policy tables. The refusal of the
union itself stays. "I chose; the agent recommended the same."

Rationale: the two columns are facts about the row that the stored shape spells in a way no single data type
names; saying the fact once, with its type, gives every control of the table to it. Rejected: display-only columns
drawn by a cell that reads the row (they show, and today's filter on Active stays lost); the adapter learning to
read a union of structs (broader, and the rule for a field whose type differs between shapes would have to be
decided first).

Reverse: the derived properties are deleted from the table's definition and the two columns become display-only
overrides; or a new decision types the union in the adapter.
