---
type: Decision
title: "The new table replaces the list tables first; the review region moves later and the data grid stays"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "List tables first"
  - "Every table, review and grid too"
  - "Nothing yet: a new kind beside them"
recommended: "List tables first"
answer: "List tables first"
---

Question: which tables does the new table replace first? The tablecn data table in
`packages/foundation/ui-system/ui/src/components/data-table` serves the Items page and the Result and Match steps of
the import; the review region (`packages/review/src/Region`) drives TanStack Table with its own facet rules; a
separate `DataGrid` serves bulk editing as a spreadsheet ([report 02](../research/02-the-tables-we-have.md)).

Answer: the list tables first. The new table replaces the data table behind Items, Result and Match. It is designed
so that the review region can move onto it later, as a step of its own, and the `DataGrid` stays as it is. "I chose;
the agent recommended the same."

Rationale: the import's review screens are where a wrong change costs the person most, so they are not touched until
the table has proved itself on plain lists. Rejected: every table with the review region and the grid (inline
editing, undo and the review's outcomes in the design from the start, and nothing ships until the hardest screen
works); a new kind beside the existing tables (the smallest risk, but the app keeps two table families and the person
meets two sets of filter and sort controls).

Reverse: a new decision that brings the review region or the data grid into the first goal; the design then covers
editing and the review's outcomes before anything is replaced.
