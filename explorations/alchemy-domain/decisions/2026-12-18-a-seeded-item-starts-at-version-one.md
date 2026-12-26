---
type: Decision
title: "An item seeded into the model starts at version 1"
date: 2026-12-18
state: superseded
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#4
options:
  - "Start at 1, accept it"
  - "Carry the old revision"
recommended: "Start at 1, accept it"
answer: "Start at 1, accept it"
superseded_by:
  - "decisions/2026-12-25-items-from-before-the-model-are-no-longer-copied-into-it"
---

Asked for catalog-31 and host-24, after
[items stored before the model are seeded once](2026-12-10-items-stored-before-the-model-are-seeded-once.md), which
settled the seeded item's date but not its revision.

**Question:** each item stored before the model is seeded once through `CreateItem`, so its stream starts at version 1.
An editor opened before the seeding still holds the old revision, and its next Save is refused once as changed by
someone else, with Edit again keeping what was typed. Is that acceptable?

**Answer:** I chose to start at 1 and accept it; the agent recommended the same. The seeding stays one plain
`CreateItem` an item. The rare editor open during the one seeding gets one "changed by someone else", its typed values
kept.

**Why:** it touches only editors open during a one-time event, and the person loses nothing typed. Rejected: carrying
the stored revision forward, which adds a seed-only path to every item's history for that one event.
