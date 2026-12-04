---
type: Decision
title: "After the experiment the held-row lists move first; Items moves second, with the query compiled to SQL"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Held-row lists first, Items second"
  - "Items first"
  - "Items first, by holding all its rows"
recommended: "Held-row lists first, Items second"
answer: "Held-row lists first, Items second"
---

Question: after the experiment, which lists move onto the new table first?
[The experiment runs the query in the browser](2026-12-04-a-served-screen-run-in-the-browser.md) over held rows.
People, the Result step and the Match step already hold all their rows in the page (`ListTable` and
`RecordsTable`). The Items page is paged by D1: moving it needs the same query compiled to SQL for filtering,
sorting, grouping, totals and facet counts ([report 02](../research/02-the-tables-we-have.md)).

Answer: the held-row lists first, Items second. The first goal graduates the experiment and moves People, Result
and Match, which need nothing the experiment has not proved. The second goal writes the SQL side behind the same
data-source contract and moves Items, with the alchemy-domain packet's `ItemsPage` query. Items keeps today's table
until then. "I chose; the agent recommended the same."

Rationale: the table is in real use sooner, and the SQL compiler is designed against a table that already works.
None of the three first lists is an Alchemy block today, so the adapter's core reads a row's Effect Schema and a
block is one way of naming one; a list that holds its rows gives its schema directly. Rejected: Items first (the
list people use most and the fullest test, but the first goal then includes the SQL compiler and the server
contract, and lands on the catalog while move 4 of alchemy-domain is open); Items first by loading every item into
the browser (no SQL, and wrong beyond a few thousand items).

Reverse: a new decision that puts Items in the first goal, with the SQL side.
