---
type: Decision
title: "A row with a blank value sorts last, whichever way the sort runs"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Last, both directions"
  - "Blank is the smallest value"
  - "The person chooses per sort"
recommended: "Last, both directions"
answer: "Last, both directions"
---

# A row with a blank value sorts last, whichever way the sort runs

**Question.** In the new data table, where do rows with a blank value go when a person sorts by that column? The
Items page puts them last whichever way the sort runs: its SQL orders the blank ones after the rest, since "an item
with no reorder point or date has nothing to be ordered by".

**Answer.** I chose Last, both directions. The agent recommended the same. A row whose value is blank follows the
rows that have one, ascending or descending.

**Rationale.** A blank has nothing to be ordered by, and the values a person sorted for are then always at the top.
It is what Items does today, so a list keeps its behaviour when it moves to the new table. Blank as the smallest
value, as a spreadsheet and SQL have it, shows the blanks first to someone looking for the smallest value. A choice
per sort is one more control on every sort and one more field in a stored view and the URL.

**Reversal.** A new decision that names the other order; the comparison is one function of the interpreter.
