---
type: Decision
title: "A column's Format menu lists every rule its data type admits, with the parameters its table declares"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Every admitted rule, declared parameters"
  - "Also an editor in the menu"
  - "A short hand-picked list per type"
recommended: "Every admitted rule, declared parameters"
answer: "Every admitted rule, declared parameters"
superseded_by:
  - "explorations/data-table/decisions/2026-12-04-a-column-that-reads-a-unit-lists-only-formats-that-keep-it#every admitted rule, on a column whose own format reads a unit"
---

Question: the port's value-format rules take parameters (a unit, a currency, labels, a prefix, a date pattern, a
zone). [Each of the thirteen types drives every format that applies](2026-12-04-thirteen-types-every-format-and-metric.md),
choosable for a column. Which choices does a column's Format menu list?

Answer: every admitted rule, with declared parameters. A column lists each rule its data type admits, with the
parameters its table's definition declares for it: on Items, Qty on hand lists its formats in its UoM and Unit cost
in USD; the "Every type" table declares one of every rule. A rule that needs a parameter the table did not declare
is not listed, and nobody types a parameter. "I chose; the agent recommended the same."

Rationale: every rule of the port stays reachable, and a person cannot label a quantity with a unit or a currency
the data does not hold. Rejected: an editor in the menu to type a unit, currency, pattern or labels (more to build,
and it lets a value be mislabelled); a short hand-picked list per type (not the port's list, so not "every format").

Reverse: a new decision that adds the editor; the menu gains a form and the view keeps a typed parameter.
