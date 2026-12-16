---
type: Decision
title: "A saved edit can be undone while its record is unchanged since"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Undo the last edits, while unchanged since"
  - "Undo and redo"
  - "No undo"
recommended: "Undo the last edits, while unchanged since"
answer: "Undo the last edits, while unchanged since"
---

# A saved edit can be undone while its record is unchanged since

**Question.** The new table saves an edit when its cell is confirmed. The import already lets a confirmed import
be taken back while its records are unchanged. What can a person take back after a saved edit?

**Answer.** I chose undoing the last edits while the record is unchanged since. The agent recommended the same.
Ctrl+Z, and a line after each save ("Qty on hand: 8 to 12 · Undo"), step back through this visit's edits, newest
first. An undo is a new save of the old value, and is refused in words if someone changed the record since. The
list of edits is gone on leaving the page.

**Rationale.** A slip costs one key, and an undo never writes over a change the person has not seen. Redo as well
is more to build and to keep right when a save is refused midway. No undo would leave a slip to be found and typed
back.

**Reversal.** A new decision that adds redo or drops undo; the list of this visit's edits is one piece of state.
