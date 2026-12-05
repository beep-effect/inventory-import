---
type: Decision
title: "While a row has a save out, no other cell of that row opens its editor"
date: 2026-12-04
state: answered
chose: benjamin
asked: dialog
decides: explorations/data-table
options:
  - "Not until the save answers"
  - "Yes; saves queue in order"
recommended: "Not until the save answers"
answer: "Not until the save answers"
---

# While a row has a save out, no other cell of that row opens its editor

**Question.** A save takes a moment, and each save names the version of the record it was made on. While one cell
of a row is saving, may the person edit another cell of the same row? Other rows are never held.

**Answer.** I chose not until the save answers. The agent recommended the same. Focus can move anywhere, but
another cell of that row opens its editor only once the first save has answered, on the record's new version.

**Rationale.** It is what Items' form does today: no queue, and a refused save never has later ones written behind
it. A queue would be faster for entering a whole row, but a refusal would have to cancel what waits behind it, or
those saves would write over values the person never saw saved.

**Reversal.** A new decision that queues saves; it is one rule of when a cell may open.
