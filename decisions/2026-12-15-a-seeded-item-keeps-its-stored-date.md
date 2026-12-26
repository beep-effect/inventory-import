---
type: Decision
title: "An item seeded into the model keeps the date it was stored"
date: 2026-12-15
state: superseded
chose: benjamin
asked: dialog
options:
  - "Keep the stored date"
  - "Show the seed day"
  - "Stored date in itemRow only"
recommended: "Keep the stored date"
answer: "Keep the stored date"
decides: goals/alchemy-domain-uptake#4
superseded_by:
  - "decisions/2026-12-25-items-from-before-the-model-are-no-longer-copied-into-it"
---

# An item seeded into the model keeps the date it was stored

**Question.** Move 4 sends `CreateItem` once for each item stored before the model. The model stamps a create with the
time it is sent, so without more work every such item would read "Added" on the seed day and lose its real date. Which
date does a seeded item show on the Items page?

**Answer.** I chose; the agent recommended the same. `CreateItem` and `ItemCreated` gain an optional "created on" field
that only the seed fills, under decision 35's rule for a new field. The Items page keeps the date the person already
saw.

**Rejected.** Showing the seed day loses the real date on the page for every older item. Writing the stored date only
into the page's rows keeps it off the record, and a rebuild of the rows from events loses it again.
