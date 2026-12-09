---
type: Decision
title: An ordinary array of schema values is its Collection
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - Use Collection
  - Use Array
  - Use domain names only
recommended: Use Collection
answer: Use Collection
decides: goals/schema-owned-operations
---

Use `Row.Collection` for the ordinary, possibly empty, ordered sequence of rows that preserves duplicates, and `Row.Collection.FromJson` for its JSON text representation. Give a distinct constrained sequence, set or domain batch a name that conveys its contract. A caller reading an unknown list can pass `Row.Collection.decodeUnknownEffect` directly to `Effect.flatMap`.
