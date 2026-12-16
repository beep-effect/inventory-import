---
type: Decision
title: "The catalog model's Worker failing on the import's commands is the records not reached"
date: 2026-12-01
state: answered
governs:
  - apps/inventory/test/server/WorkerFaults.slow.test.ts
  - apps/inventory/src/server/Models.service.ts#workerFailed
---

The catalog lane of step 6 of [reference-grade](../../../goals/reference-grade/PLAN.md) types the six places where the
catalog model's Worker cannot be reached or answers with a fault
([decision](2026-12-01-the-model-workers-faults-are-typed-in-the-catalog-lane.md)): the staging's send
(`StageUploadOverCatalog`), the read of an import's last change (`lastChange`), and the sends of Confirm, Take back,
Reopen and Remove (`ImportCommandsOverCatalog`), in `apps/inventory/src/server/Models.service.ts`. That decision said
"one refusal the screen words through `sayError`" and named neither the refusal nor its words. Benjamin delegated
this decision to the orchestrator (night of 2026-12-01); the orchestrator chose the recommendation. Benjamin can
supersede it.

- Question: which refusal?
- Answer: "StorageUnavailable (Recommended)". The model's Worker is where the catalog's records live (its event
  store), so its failing is the kernel's `StorageUnavailable`
  ([decision](2026-12-01-a-storage-failure-is-one-kernel-refusal.md)): "write" for the five sends, "read" for
  `lastChange`. The ports carry this refusal already, and a failed Confirm or Take back still leaves its "failed,
  nothing was written" line in Activity.
- What the person reads, before: "Something went wrong on our side" (a 500).
- After, for a send: "The records could not be reached", then "Nothing was saved. Try again in a moment."
- After, for the read: "The records could not be reached", then "Nothing could be loaded just now. Try again in a
  moment."
- Rejected: a refusal of its own (a new kernel error with new words naming the import's service), which tells D1 and
  the Worker apart on screen but needs new sentences and widens every port again.
- Where: `apps/inventory/src/server/Models.service.ts`; [reference-grade PLAN](../../../goals/reference-grade/PLAN.md),
  "Step 6, defects".
- Reverse: a new decision with the refusal of its own and its words.
