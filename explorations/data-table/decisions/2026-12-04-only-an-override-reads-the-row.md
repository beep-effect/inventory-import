---
type: Decision
title: "Only a property override's cell reads the rest of its row"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Only a property override"
  - "A column names a sibling field"
  - "Quantity becomes a struct value type"
  - "Bare number until the first goal"
recommended: "Only a property override"
answer: "Only a property override"
superseded_by:
  - "explorations/data-table/decisions/2026-12-04-a-format-may-read-the-sibling-it-names#the rejection of a column that names a sibling property as its unit"
---

Question: a cell sometimes needs another field of its row. Slice 1 draws the quantity on hand with the row's unit
("3,911 BX"). The match has three levels ([three levels of match](2026-12-04-three-levels-of-match.md)): a
property override, a named value type, the data type. Which of them may read the rest of the row?

Answer: only a property override. A screen's override cell receives the typed row beside its value. A value type's
cell and a data type's cell receive the value alone.

Rationale: the override is the one level that already knows which row's table it is written for, so the row's type
is at hand and the compiler holds the cell to it. A value-type cell and a data-type cell stay free of any row, so
they draw in every table, one known only at run time included. Rejected: a column that names a sibling property as
its unit, which the kit would draw as a pair, one more concept in a column's definition for one case; a quantity
that is a struct value type of amount and unit, the cleanest model and a change to the catalog's stored row, which
[a scratch query over `StoredItem`](2026-12-04-a-scratch-items-query-over-storeditem.md) keeps untouched; the bare
number until the first goal.

Reverse: the override cell's props lose the row, and a pairing is said in the column's definition.
