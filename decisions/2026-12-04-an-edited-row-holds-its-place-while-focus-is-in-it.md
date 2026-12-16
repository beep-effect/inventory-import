---
type: Decision
title: "An edited row holds its place while focus is in it"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Holds its place while focus is in it"
  - "Moves or leaves at once; focus follows"
  - "Stays until the query changes"
recommended: "Holds its place while focus is in it"
answer: "Holds its place while focus is in it"
---

# An edited row holds its place while focus is in it

**Question.** A person edits a cell and the saved value makes its row no longer match the filter, or belong higher
or lower in the sort, or in another group (Qty on hand 8 becomes 0 under a filter "Qty on hand above 0"). What does
the row do?

**Answer.** I chose that it holds its place while focus is in it. The agent recommended the same. The count line
and the totals show the stored truth at once, a quiet line on the row says it will move or leave, and it goes when
focus leaves the row.

**Rationale.** The row a person is working on never jumps away under them, and no number on screen is stale.
Moving at once would keep the table exactly to its query but take the row from under the person's hands. Staying
until the query changes would show rows that no longer match, with no word saying so.

**Reversal.** A new decision that moves the row at once or keeps it longer; it is one rule of which rows are held.
