---
type: Decision
title: "The table's query is the port's tagged tree, ordering and aggregation, run by an interpreter of our own"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "The port's tree, with our own interpreter"
  - "Alchemy's Filter<T>, reused"
  - "A new table language, informed by both"
recommended: "The port's tree, with our own interpreter"
answer: "The port's tree, with our own interpreter"
---

Question: which filter language does the table speak? The port's is a tagged tree (and, or, not over leaves such as
eq, gt, in and isNull, each naming a property) that `Filter.policy.ts` checks against a property's `DataType` at run
time; nothing in the port evaluates it over rows ([report 01](../research/01-the-osdk-port.md)).
`@alchemy.run/domain` has `Filter<T>`, a Prisma-style record typed by the field's TypeScript type, with an in-memory
`matches` and `sort`, taken only by keyed reads; no screen here uses it
([report 05](../research/05-alchemys-read-side.md)).

Answer: the port's tree, with our own interpreter. A table's query is data: the tagged filter tree, an ordering, a
grouping, aggregations and a page. The experiment writes the interpreter the port lacks: evaluate a filter, sort,
group and total over held rows. "Contains", "starts with" and "ends with" on text are added as leaves, since the
port has no plain string match. A lowering to Alchemy's `Filter<T>` is written only when a keyed read needs one. "I
chose; the agent recommended the same."

```text
TableQuery {
  where:     And [ Eq(status, "Ready"), Gt(quantity, 0) ]
  orderBy:   [ { property: sku, direction: asc } ]
  groupBy:   [ Exact(category) ]
  aggregate: [ Count, Sum(quantity) ]
  page:      { size: 50, token }
}
checkFilter(where, objectType.properties)   exists in the port
runQuery(query, rows)                       NET-NEW: rows, groups, totals, facets
toSql(query)                                later, from the same data
```

Rationale: it follows [the port's metadata in the middle](2026-12-04-port-metadata-in-the-middle.md), whose policies
key on `DataType`; a tagged tree is shown as filter chips as it stands and can be compiled to SQL later. Rejected:
Alchemy's `Filter<T>` reused (less to write and one filter language in the repository, but it is typed by TypeScript
types, so a date held as a string filters as text, the port's policies do not apply to it, and it has no grouping or
aggregation); a new table language informed by both (the cleanest names, but a third language, with the port's
policies rewritten against it).

Reverse: a new decision that makes Alchemy's `Filter<T>` the table's language; the interpreter's filter half is
replaced by `matches`, and the policies are rewritten over TypeScript types.
