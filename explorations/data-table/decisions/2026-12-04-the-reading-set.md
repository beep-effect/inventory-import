---
type: Decision
title: "The experiment's screen has the reading set of interactions and nothing that writes"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "The reading set"
  - "Reading set, plus selection"
  - "Everything, inline editing too"
recommended: "The reading set"
answer: "The reading set"
superseded_by:
  - "explorations/data-table/decisions/2026-12-04-the-table-edits-a-value-in-its-cell#nothing that writes, as far as editing a value in its cell"
---

Question: which interactions does the experiment's screen have beyond the five features (cell values, a faceted
filter, sorting, totals, grouping)? The list tables today have search, multi-sort, filters joined by and/or, column
visibility and pinning, cards on a phone and row actions supplied by the caller; row selection is switched off on
every one ([report 02](../research/02-the-tables-we-have.md)). Signalt adds a column menu, a coverage row, type
icons, drag select, a context menu, inline editing and a record sheet
([report 03](../research/03-the-signalt-table.md)).

Answer: the reading set. A column menu (sort, filter, move, hide, pin), filter chips joined by and/or, the search
box, multi-sort, column resize, type icons in the headings, the coverage row, keyboard movement through the cells,
virtualised rows, a slot for row actions and cards on a phone. Nothing that writes: no selection, no drag select, no
context menu, no editing. "I chose; the agent recommended the same."

Rationale: it is everything a list needs to replace today's tables, and nothing built ahead of a need: no list uses
selection, and editing is the `DataGrid`'s, which [stays as it is](2026-12-04-list-tables-first.md). Rejected: the
reading set with selection, drag select, an action bar, a context menu and a row-open callback (wanted for bulk
actions later); everything with inline editing (overlaps the `DataGrid`, and brings validation, undo and saving into
the experiment).

Reverse: a new decision that adds selection or editing, when a list needs a bulk action or an edit in place.
