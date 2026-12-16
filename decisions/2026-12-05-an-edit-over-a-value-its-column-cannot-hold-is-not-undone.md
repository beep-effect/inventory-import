---
type: Decision
title: "An edit over a value its column cannot hold is not undone, and its line says so"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "No, the line says so"
  - "Yes, written back as it was"
recommended: "No, the line says so"
answer: "No, the line says so"
---

# An edit over a value its column cannot hold is not undone, and its line says so

**Question.** A saved edit can be undone while its record is unchanged since
([decision](2026-12-04-a-saved-edit-is-undone-while-the-record-is-unchanged.md)). An undo is a new save of the old
value. May an edit be undone when the value it replaced was not one its column can hold, such as 21.5 in a
whole-number column like Qty on hand?

**Answer.** I chose no. The agent recommended the same. Undo is not offered for that edit, and the line after its
save says why, naming the column and the old value.

**Rationale.** Nothing is ever written back that its column could not hold. Only rows already holding a value of
the wrong type are touched, and the person sees the old value named on the line, so it can still be typed back by
hand into a field that accepts it.

**Rejected.** Writing the old value back as it was, which needs one more case in the edit's schema to keep a value
of the wrong type, and returns the row to a value the column refuses.

**Reversal.** A new decision that writes the old value back; the edit's record gains a case for a value kept as it
was.
