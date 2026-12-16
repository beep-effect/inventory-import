---
type: Decision
title: "The new table edits a value in its cell, built as its own slice of the experiment"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
options:
  - "Yes, as its own slice in the experiment"
  - "Yes, but only when Items moves to it"
  - "No; editing stays the DataGrid's"
recommended: "Yes, as its own slice in the experiment"
answer: "Yes, as its own slice in the experiment"
supersedes:
  - "explorations/data-table/decisions/2026-12-04-the-reading-set#nothing that writes, as far as editing a value in its cell"
---

Question: [the experiment's screen has the reading set and nothing that writes](2026-12-04-the-reading-set.md), with
editing left to the `DataGrid`. Benjamin asked whether the new table can support inline editing. Should it gain
editing a value in its cell, with the editor chosen by the column's data type and the value checked by the column's
schema?

Answer: yes, as its own slice in the experiment, after the slice that adds moving, pinning and resizing a column,
keyboard movement and long lists. The editor is matched on the column's data type as the cell and the filter input
are; what a person types is decoded by the column's own schema and a wrong value is refused in the cell, naming the
field; the table's source gains a write contract, shaped so the Items page's existing save and its handling of a
conflict fit it. In the experiment it writes to held rows. What saving, undo and who may edit mean are asked of
Benjamin before the slice is built. "I chose; the agent recommended the same."

Rationale: the experiment is the cheap place to learn the editor per data type, and the keyboard movement of the
slice before it already enters and leaves a cell. Rejected: editing only when Items moves to the table (the
experiment stays read-only and less is learned early; the first goal ships a table that cannot edit); no editing
(the earlier answer, with the `DataGrid` as the place to edit in bulk).

Reverse: a new decision that takes editing out again; the write contract and the editors are their own files and
the reading set does not depend on them. Selection, drag select and a context menu stay out, as the reading set
has them.
