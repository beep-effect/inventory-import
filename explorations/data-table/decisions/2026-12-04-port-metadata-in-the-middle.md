---
type: Decision
title: "A table is derived from the port's metadata, which an adapter builds from an Alchemy block"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Port metadata in the middle"
  - "The row's Effect Schema directly"
  - "The block's type alone"
recommended: "Port metadata in the middle"
answer: "Port metadata in the middle"
---

Question: what is a table derived from? A column is written by hand today. The OSDK port in
`scratchpad/experiments/data-table/core` has table metadata (`ObjectType`: properties, each with a `DataType` and a
`ValueFormat`), and its `Filter.policy.ts` and `Aggregation.policy.ts` check operators against it. Of the
`@alchemy.run/domain` blocks, a paged query carries an Effect Schema for a row and a view one for its state; a
projection declares the events it reads and no row schema ([report 05](../research/05-alchemys-read-side.md)).

Answer: the port's metadata sits in the middle. An adapter turns an Alchemy block into an `ObjectType` once, and it
is the only code that knows Alchemy. The table reads `ObjectType` alone and matches, exhaustively and in one place,
on each property's `DataType`. A typed layer over it keeps the field names of a known block literal, so a column
that the block does not have is a compile error; a table whose columns are known only at run time (an import's
preview) is made from an `ObjectType` value directly. "I chose; the agent recommended the same."

```text
a paged query (its row schema) or a view (its state schema)
   |  the adapter, the only Alchemy-aware code
   v
ObjectType { properties: { sku: String, quantity: Decimal with a unit format, status: String } }
   |  one exhaustive match on the DataType
   v
a cell, a filter input, a facet list, a totals cell, a group row
```

Rationale: the port's policies already key on property types, so "which operators, which aggregates, which format"
is written once and the table does not repeat it. The table stays free of Alchemy and can show anything that is
given an `ObjectType`. It costs a second type system beside Effect Schema, and a mapping between them that must be
kept honest by tests. Rejected: reading the row's Effect Schema directly (one type system, but the AST does not say
what a string means, so meaning would come from annotations each model must add, and every consumer would walk the
AST); the block's type alone (the strongest checking while writing a table, but a table whose columns are known only
at run time cannot be expressed, so a second mechanism would be needed).

Reverse: a new decision that makes the row's schema the source; the adapter becomes the table's own reader, and the
match moves from `DataType` to the schema's annotations.
