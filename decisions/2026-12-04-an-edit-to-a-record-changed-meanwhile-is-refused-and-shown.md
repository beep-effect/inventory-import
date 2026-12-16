---
type: Decision
title: "An edit to a record someone changed meanwhile is refused, and both values are shown"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Refuse; show theirs, ask"
  - "Save if that field is untouched"
  - "The last save wins"
recommended: "Refuse; show theirs, ask"
answer: "Refuse; show theirs, ask"
---

# An edit to a record someone changed meanwhile is refused, and both values are shown

**Question.** Someone else saved the same item after this person's rows were loaded; today's Items editor gets an
"item changed" refusal that carries the newer item. The person then confirms an edit to one cell of that row. What
happens?

**Answer.** I chose to refuse, show theirs and ask. The agent recommended the same. Nothing is written. The row
refreshes to what is stored, the cell stays open with the person's value beside the stored one, and they choose to
keep theirs or take the stored value.

**Rationale.** It is what today's editor does: it never writes over a newer save unseen. Saving when the other
person changed other fields only would interrupt less, but a rule across two fields (a quantity and its unit) can
be broken by two saves that each looked right. The last save winning lets one person undo another's change without
ever seeing it.

**Reversal.** A new decision that merges by field or lets the last save win; it is what the write contract does
with one refusal.
