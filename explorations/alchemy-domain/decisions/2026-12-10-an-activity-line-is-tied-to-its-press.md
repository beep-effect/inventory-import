---
type: Decision
title: "A model's import line is tied to its press, and shown once D1 holds that press"
date: 2026-12-10
state: answered
governs:
  - packages/catalog/host/src/ModelLineStore.adapter.ts
  - apps/inventory/src/server/Models.service.ts#ImportCommandsOverCatalog
chose: orchestrator
asked: delegated
options:
  - "Tie each line to its press"
  - "Accept the extra line for now"
  - "Hold the switch"
recommended: "Tie each line to its press"
answer: "Tie each line to its press"
decides: goals/alchemy-domain-uptake#3
superseded_by:
  - "explorations/alchemy-domain/decisions/2026-12-26-confirm-and-take-back-are-answered-by-the-model-alone#a line is shown once D1 holds its press"
---

# A model's import line is tied to its press, and shown once D1 holds that press

**Question.** Activity moves onto the model's import lines (catalog-17). The model can take a Confirm or a Take back
whose D1 write is then refused; it still writes its line to `importLineRow`, so Activity would say "Took back an
import" while every item is still stored, and a second press would add a second line. `importLineRow` names no press:
a line's id comes from its event's position and its time is the walk's. What does Activity show for a press whose D1
write was refused?

**Answer.** The orchestrator chose the recommendation; Benjamin is away until about 2026-12-14 and delegated his
decisions. A new migration gives `importLineRow` a column naming its press (the confirm's batch id, or the
take-back's id), and Activity shows a model line only once `importBatch` holds that press. The person reads the
failure line, then one line for the press that landed, as "D1 wins" of
[2026-11-30](../../../decisions/2026-11-30-an-items-page-edit-before-a-take-back-d1-wins-and-it-is-logged.md) keeps.

**Rejected.** Accepting the extra line would have Activity say a take-back happened while the items are still there.
Holding the switch would leave catalog-17 waiting on work that has no date.
