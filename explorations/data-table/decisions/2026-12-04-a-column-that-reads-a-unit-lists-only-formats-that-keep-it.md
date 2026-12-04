---
type: Decision
title: "A column whose format reads a unit lists only the formats that keep the unit"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Not on a column that reads a unit"
  - "List them everywhere, as built"
recommended: "Not on a column that reads a unit"
answer: "Not on a column that reads a unit"
supersedes:
  - "explorations/data-table/decisions/2026-12-04-a-column-lists-every-admitted-format-with-declared-parameters#every admitted rule, on a column whose own format reads a unit"
---

Question: [a column's Format menu lists every rule its data type admits](2026-12-04-a-column-lists-every-admitted-format-with-declared-parameters.md).
A quantity that carries a unit (Qty on hand, Reorder point, each reading its unit from UoM) is a whole number, whose
type admits Percent, Per mille and Basis points; the menu so listed them, reading "245,500%" for 2,455 BX with the
unit dropped. Should a column whose format reads a unit still list these three?

Answer: not on a column that reads a unit. A column whose own format reads a unit lists only the formats that keep
it: Default, Number, Thousands, Millions, Billions. A plain number column still lists every rule its type admits.
"I chose; the agent recommended the same."

Rationale: a percent of a quantity in boxes is not a reading anyone would choose, and it drops the unit the column
exists to show; the house style asks what a column means, not only what its type is. Rejected: listing them
everywhere, since nobody is forced to pick them.

Reverse: a new decision that lists every admitted rule again; the exception is one rule of the format choices.
