---
type: Decision
title: "A save to a record that is no longer there says so in its own words"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Its own words: the record is gone"
  - "The same as any failed save"
recommended: "Its own words: the record is gone"
answer: "Its own words: the record is gone"
---

# A save to a record that is no longer there says so in its own words

**Question.** A save can find that the record is no longer there: on Items its import was taken back by someone
else, and the server answers that the item was not found. What does the cell say?

**Answer.** I chose its own words. The agent recommended the same. The cell says the item is no longer there and
that it may have been taken back with its import. Nothing is saved, and the row leaves the table when focus leaves
it.

**Rationale.** The person knows that trying again will not help. The words of any failed save ("Could not save. Try
again.") would have them retry a save that can never succeed.

**Reversal.** A new decision that folds it into the failed save; it is one case of the write service's refusals.
