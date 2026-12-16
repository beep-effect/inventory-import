---
type: Decision
title: "The table's rows and state are held by a core of our own, in atoms; TanStack Table is not under it"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "A core of our own, in atoms"
  - "Keep TanStack Table underneath"
  - "Decide after a spike of each"
recommended: "A core of our own, in atoms"
answer: "A core of our own, in atoms"
superseded_by:
  - "explorations/data-table/decisions/2026-12-04-a-long-list-is-windowed-by-a-rule-of-our-own#rendering uses react-virtual only"
---

Question: what holds the table's rows and state? The list table is TanStack Table 9 with a custom filtering feature
and `data-table-state.ts`, 493 lines that bridge its state to atoms and the URL
([report 02](../research/02-the-tables-we-have.md)). Once the query is data that our interpreter, or later the
server, runs, TanStack's filter, sort, group and facet row models go unused; what it would still give is the state
of column size, order, pin and visibility. Signalt's grid is its own code on a virtualizer, with React state hooks
that `bun run check` refuses here ([report 03](../research/03-the-signalt-table.md)).

Answer: a core of our own, in atoms. The table's state is schemas held in atoms: the query, and the view (column
order, widths, hidden and pinned columns, expanded groups). The URL codec is derived from those schemas. Rendering
uses `@tanstack/react-virtual` only. "I chose; the agent recommended the same."

Rationale: one state system, typed by property name from the metadata to the cell, with no bridge. It costs column
sizing, pinning and keyboard movement, which are ours to write and test; Signalt's pure `logic.ts` (167 lines) and
its grid markup are the model. Rejected: TanStack Table kept underneath in manual mode (sizing, pinning and ordering
ready-made and a sibling for the `DataGrid`, but two state systems stay bridged and its column, filter and sort
types are keyed by strings, so the typed layer stops at its boundary); a spike of each before deciding.

Reverse: a new decision that puts TanStack Table under the primitives; the view's atoms become its state and the
bridge returns.
