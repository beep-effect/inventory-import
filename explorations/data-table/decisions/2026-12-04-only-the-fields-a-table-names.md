---
type: Decision
title: "A table's columns are only the fields it names; everything else about a column is derived"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Only the fields a table names"
  - "Every field, with opt-outs"
  - "Named columns shown, the rest in the picker"
recommended: "Only the fields a table names"
answer: "Only the fields a table names"
---

Question: which of a row's fields become columns of a table? `StoredItem` has about twenty fields, some of them
internal (an id, a revision, creation metadata). Each list writes its columns by hand today: label, type, filter,
cell and order ([report 02](../research/02-the-tables-we-have.md)).

Answer: only the fields a table names. A table lists its columns by name, in order, in one typed line. A field it
does not name does not exist in that table, not even in the column picker, and a name the row does not have is a
compile error. Label, type, format, filter, sort, totals and grouping are derived. "I chose; the agent recommended
the same."

```text
Table.of(Items, catalogKit).columns("sku", "name", "category", "uom", "quantity", "unitCost", "updatedAt")
```

Rationale: the list of names is the one hand-written part, and it is the product choice of what a list shows. A new
field on a row never reaches a screen until someone adds its name. Rejected: every typed field a column unless
excluded (the least to write, but a new or internal field reaches every table's picker the day it is added); named
columns shown with the rest hidden in the picker (a tidy default with the same exposure).

Reverse: a new decision that offers unnamed fields in the column picker, with a list of exclusions.
