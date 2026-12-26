---
type: Decision
title: "Items stored before the model are seeded into it once"
date: 2026-12-10
state: superseded
chose: benjamin
asked: dialog
options:
  - "Seed them once with CreateItem"
  - "Keep reading the old item table"
recommended: "Seed them once with CreateItem"
answer: "Seed them once with CreateItem"
decides: goals/alchemy-domain-uptake#4
superseded_by:
  - "decisions/2026-12-25-items-from-before-the-model-are-no-longer-copied-into-it"
---

# Items stored before the model are seeded into it once

**Question.** Move 4 puts the Items page on the model's queries. An item stored before the model has no `Item` record
in it, so a page that reads only the model would leave it out. How do those items reach the Items page?

**Answer.** I chose; the agent recommended the same. A one-time step sends `CreateItem` for each stored item the model
has no record of. From then on the Items page reads the model alone: one source, no item lost.

**Rejected.** Reading the old `item` table beside the model would keep two reads in step until no older item remained.
