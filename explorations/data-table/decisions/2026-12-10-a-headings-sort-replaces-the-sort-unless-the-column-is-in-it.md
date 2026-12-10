---
type: Decision
title: "A heading's sort replaces the sort unless the column is already in it"
date: 2026-12-10
state: answered
decides: goals/data-table#7
chose: orchestrator
asked: delegated
options:
  - "Keep as built: clicking a heading replaces the sort unless the column is already in it (in which case it toggles/removes it)."
  - "Always append to multi-sort."
recommended: "Keep as built: clicking a heading replaces the sort unless the column is already in it (in which case it toggles/removes it)."
answer: "Keep as built: clicking a heading replaces the sort unless the column is already in it (in which case it toggles/removes it)."
---

# A heading's sort replaces the sort unless the column is already in it

Rule R19 in `QueryEdit.rules.ts`: choosing a sort direction from a column's heading replaces the current sort keys
unless that column is already in the sort, in which case it toggles its direction or removes it; multi-column sorting
is built from the Sort menu. People, Result, and Match all offer sortable headings.

The orchestrator, to whom Benjamin delegated decisions while away, chose to keep R19 as built.

Rejected: always appending heading clicks to a multi-column sort, which would leave stale primary sort keys active
when a person expects a heading click to sort by that column.

To reverse: change heading sort updates in `QueryEdit.rules.ts` to append, in a new decision that supersedes this one.
