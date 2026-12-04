---
type: Decision
title: "A column's format may read the sibling field it names; the cell still never receives the row"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "A format may read its named sibling"
  - "Constants only"
recommended: "A format may read its named sibling"
answer: "A format may read its named sibling"
supersedes:
  - "explorations/data-table/decisions/2026-12-04-only-an-override-reads-the-row#the rejection of a column that names a sibling property as its unit"
---

Question: the port's value formats can name a sibling field to read: a currency code, a unit of measure, a time
zone. Earlier the same day Benjamin answered that
[only a property override's cell reads the rest of its row](2026-12-04-only-an-override-reads-the-row.md), which
rejected "a column that names a sibling property as its unit". With formats now choosable per column
([thirteen types, every format and metric](2026-12-04-thirteen-types-every-format-and-metric.md)), may a column's
format read the sibling it names, so that Qty on hand's "3,911 BX" is data and not a hand-written cell?

Answer: a format may read its named sibling. A format names one field of the row; resolving the table refuses a
format whose sibling is missing or is not text, naming both fields. The value is formatted with the sibling's value
before it reaches the cell, so a value-type cell and a data-type cell still receive the value alone, and only a
property override's cell receives the row. "I chose; the agent recommended the same."

Rationale: the port's currency, unit and zone rules are built for exactly this, and a per-column format menu that
could not say "the unit is in UoM" would leave the most common quantity column to a hand-written cell. The earlier
answer's concern, that cells stay free of any row, is kept: the row is read by the format, not by the cell.
Rejected: constants only (one currency or one unit per column; a value that depends on its row stays a property
override, as Qty on hand was).

Reverse: a new decision that returns formats to constants; Qty on hand goes back to a property override.
