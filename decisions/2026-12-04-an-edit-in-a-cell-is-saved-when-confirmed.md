---
type: Decision
title: "An edit in a cell is saved when it is confirmed, one cell at a time"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Each cell, when confirmed"
  - "Held as a draft until Save"
  - "Each row, when the person leaves it"
recommended: "Each cell, when confirmed"
answer: "Each cell, when confirmed"
---

# An edit in a cell is saved when it is confirmed, one cell at a time

**Question.** The new table will edit a value in its cell. Today's Items editor is a form opened from the row,
with its own Save button. In a cell a person types a new value (Qty on hand 8 becomes 12) and confirms it with
Enter or leaves with Tab; Escape always abandons it. When is an edit saved?

**Answer.** I chose each cell, when confirmed. The agent recommended the same. Enter or Tab saves that one value at
once, as a spreadsheet does. The cell shows it is saving, then the stored value. A refused value stays open in the
cell with its reason.

**Rationale.** It is the least effort, and each save is one small write that can be undone. A draft held until one
Save button is safer against slips but is a second step every time, with unsaved work to lose on leaving. Saving a
row when the person leaves it checks rules across fields once but makes the moment of saving less plain.

**Reversal.** A new decision that holds edits as a draft; the editors stay and only what a confirmed edit does
changes.
