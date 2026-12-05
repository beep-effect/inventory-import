---
type: Decision
title: "The hand-written SQL list names statements and sources, not expressions"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - Statements and sources
  - Every sql fragment
recommended: Statements and sources
answer: Statements and sources
decides: goals/drizzle#16
---

I chose; the agent recommended the same.

TB-18 in `docs/standards/tables.md` lists the SQL that stays hand-written. Inside the stores' Drizzle-built
statements it names each piece of SQL text that is a statement or a source of its own: the one-row `(SELECT 1)`
source under a guarded `INSERT … SELECT`, a one-row source carrying a bound value, `json_each` of one bound value as a
source and inside `IN`, and `MATCH` on `itemSearch`, each with its places and the reason Drizzle cannot build it.
An expression inside a Drizzle-built statement (a comparison, a `CASE`, a JSON function on a column) is Drizzle's
`sql` template and is not listed. Listing every one of the stores' roughly 550 `sql` fragments was not chosen.
