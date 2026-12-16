---
type: Decision
title: "The Format menu is the same in every zone"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "Leave it as is"
  - "Hide the matching variant"
recommended: "Leave it as is"
answer: "Leave it as is"
---

# The Format menu is the same in every zone

**Question.** In the data-table experiment, a Timestamp column's Format menu offers each format twice: as the reader's
own zone reads it, and "…, in Asia/Tokyo". For a reader whose own zone is UTC+9 (Tokyo, Seoul) the two read the same
for every row. Should the menu hide the Tokyo variant when it reads like the reader's own?

**Answer.** I chose to leave it as it is; the agent recommended the same. The menu offers the same choices wherever it
is opened, so a reader at +9 sees each pair read alike. Rejected: hiding the variant there, which would make the list
of choices depend on where the menu is opened. The menu only changes how values are shown, never what is stored.
