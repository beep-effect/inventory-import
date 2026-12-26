---
type: Decision
title: "Confirm and Take back are answered by the model alone"
date: 2026-12-26
state: answered
chose: orchestrator
asked: delegated
options:
  - "The model alone"
  - "Keep the second write to the old tables"
recommended: "The model alone"
answer: "The model alone"
decides: goals/alchemy-domain-uptake#3
governs:
  - packages/catalog/domain/src/Import/Imports.handler.ts
  - packages/catalog/host/src/ImportBatchStore.adapter.ts
  - packages/catalog/host/src/ModelLineStore.adapter.ts
supersedes:
  - "decisions/2026-11-30-when-the-model-and-d1-disagree-d1-wins-and-it-is-logged"
  - "explorations/alchemy-domain/decisions/2026-12-10-a-take-back-s-activity-line-stays-d1-s-until-edititem"
  - "explorations/alchemy-domain/decisions/2026-12-10-an-activity-line-is-tied-to-its-press#a line is shown once D1 holds its press"
  - "explorations/alchemy-domain/decisions/2026-12-19-the-projection-mirrors-an-edit-into-the-legacy-item-row"
  - "explorations/alchemy-domain/decisions/2026-11-30-import-batches-writes-tables-of-its-own#today's confirm and take-back keep writing today's tables, and the Result step reads them"
  - "explorations/verification-ladder/decisions/2026-12-10-the-take-backs-batch-gets-a-slow-test-now"
---

# Confirm and Take back are answered by the model alone

**Question.** Every Confirm and Take back was written twice: by the catalog's model, and then by `ImportStore` into the
older D1 tables. Where the two disagreed, the older tables won. Edits and removals already go through the model, and the
screens read its tables. Who answers now?

**Answer.** The model alone. The orchestrator chose this as step 8 of
[the settled steps](../../../goals/alchemy-domain-uptake/history/2026-12-25-how-the-old-import-tables-leave.md).
Confirm and Take back write nothing to `item`, `importBatch`, `importOutcome`, `importChange` or `importReplaced`, and
no screen reads them. Their rows stay until step 10.

**Rationale.** Two stores that both decide have to be compared, mended and explained. With one there is no
disagreement to settle and no half-done second write to finish.

**What it replaces.** Each of these said when it would end, or held only for the second write:

- [D1 wins where the counts disagree](../../../decisions/2026-11-30-when-the-model-and-d1-disagree-d1-wins-and-it-is-logged.md)
  "goes with the bridge", which is gone.
- [A take-back's Activity line](2026-12-10-a-take-back-s-activity-line-stays-d1-s-until-edititem.md) was the older
  table's until `EditItem`. It is the model's now.
- [A line tied to its press](2026-12-10-an-activity-line-is-tied-to-its-press.md) keeps its press. It no longer waits
  for the older table to hold that press.
- [The mirror into the older item row](2026-12-19-the-projection-mirrors-an-edit-into-the-legacy-item-row.md) lasted
  until Confirm and Take back read the model.
- [Tables of its own for `ImportBatches`](2026-11-30-import-batches-writes-tables-of-its-own.md) stands. Only its
  part about today's confirm, take-back and Result step ends, which it called "a later step of its own".
- [The slow test of the take-back's one batch](../../verification-ladder/decisions/2026-12-10-the-take-backs-batch-gets-a-slow-test-now.md)
  goes with the batch. Its rule stays: a take-back stopped midway goes on, and counts nothing twice. A take-back now
  removes its items one by one, a piece at a time. The test "a take-back stopped for twenty minutes after its first
  piece takes the rest back, and nothing is counted twice" (`packages/catalog/domain/test/TakeBackItems.test.ts`)
  holds the rule. `TakeBack.slow.test.ts` and `TakeBackStanding.slow.test.ts` hold what a take-back must keep and name.

**What ended by its own words.**
[An edit before a take-back](../../../decisions/2026-11-30-an-items-page-edit-before-a-take-back-d1-wins-and-it-is-logged.md)
held "until `EditItem`". The model now knows the edit, keeps the item and names it. That file is not marked superseded
yet, because the active goal's plan still cites it.

**How to reverse.** A new decision, before step 10 drops the older tables. Imports confirmed after this change have no
rows there, so going back would first copy them from the model's tables.
