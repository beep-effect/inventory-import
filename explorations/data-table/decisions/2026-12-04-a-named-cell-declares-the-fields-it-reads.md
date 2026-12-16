---
type: Decision
title: "A named cell declares the other fields it reads"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "A named cell that declares the fields it reads"
  - "The view's row carries the whole line as text"
  - "Two columns: Added and Added by"
recommended: "A named cell that declares the fields it reads"
answer: "A named cell that declares the fields it reads"
---

Question: [cells are referred to by a registered name](2026-12-04-a-tables-definition-is-a-schema-with-the-builder-on-top.md).
Items' Added column reads a second field: it shows the day and who added the item ("Dec 31, 2025 · Sample import"),
from `createdAt` and `createdBy` ([report 10](../research/10-the-definition-as-a-schema.md)). How does Added stay
as it is?

Answer: a named cell that declares the fields it reads. The cell is registered with the other fields it reads, and
the definition's check refuses it where such a field is missing or of another type, naming both. Added looks, and
sorts by day, as today. "I chose; the agent recommended the same."

Rationale: the column keeps its own value and type, so sorting and filtering stay a day's, and what a cell reads
beyond its value is said where the check can hold it. Rejected: the view's row carrying the whole line as text
(Added would sort by its letters); two columns, Added and Added by (the table would no longer look like today's).

Reverse: a new decision that splits the column or moves the line to the row; the declared fields are one part of a
named cell's registration. [Only an override reads the row](2026-12-04-only-an-override-reads-the-row.md) stands:
a named cell that declares its fields is that override, said as data.
