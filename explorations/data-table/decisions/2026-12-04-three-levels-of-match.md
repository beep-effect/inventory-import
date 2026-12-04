---
type: Decision
title: "The match has three levels: a property, its named value type, its data type; the most specific wins"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Three levels: property, value type, data type"
  - "Two levels: property, data type"
  - "A global registry by name"
recommended: "Three levels: property, value type, data type"
answer: "Three levels: property, value type, data type"
---

Question: how does the match choose a property's cell, filter input, totals and groupings, and where does a caller
override it? In OSDK's `ObjectTable` a cell's value is `unknown`, there is no exhaustive dispatch by type, a
property's value format never reaches the cell, and a caller overrides a column with `renderCell`
([report 04](../research/04-osdk-table-and-filter-list.md)). Here the same domain values recur across screens: an
outcome is always a `StatusPill`, money is whole cents, a quantity has a unit.

Answer: three levels, the most specific winning.

1. **The data type, the floor.** The kit holds one exhaustive match over `DataType`; a tag it does not handle is a
   compile error. Every property gets a cell, its filter inputs, its totals and its groupings from it.
2. **The named value type.** The package that owns a domain value says once how it is shown, found through the
   schema's identity: an outcome is a `StatusPill` with a facet, money is cents with sum and average.
3. **The property.** A screen overrides one property of one table, with the value typed.

A kit is a plain value, composed and passed in. Nothing is registered globally. "I chose; the agent recommended the
same."

```text
const base    = Kit.byDataType({ String: {...}, Decimal: {...}, Timestamp: {...}, Boolean: {...} })
const catalog = Kit.byValueType(base, { [Outcome.identity]: { cell: StatusPillCell, filter: [Facet] } })
Table.of(Items, catalog).column("sku", { cell: ({ value }) => ... })      value: Sku
```

Rationale: the floor is proved by the compiler, a domain value is described where it is owned and never again, and a
screen still has the last word. Rejected: two levels, property and data type (simpler, but every screen that shows
an outcome, money or a quantity repeats the same override, the repetition the derivation is meant to remove); a
global registry by name (the shortest call sites, but registration is an import side effect whose order matters,
nothing proves a kind is handled, and a test cannot swap a kit without touching global state).

Reverse: a new decision that drops the value-type level; its entries become per-property overrides on each screen.
