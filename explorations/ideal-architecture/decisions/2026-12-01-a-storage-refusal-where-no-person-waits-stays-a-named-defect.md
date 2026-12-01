---
type: Decision
title: "A storage refusal where no person waits stays a defect, named by the refusal itself"
date: 2026-12-01
state: answered
---

Step 6 of [reference-grade](../../../goals/reference-grade/PLAN.md) types a storage failure as the kernel's
`StorageUnavailable` ([decision](2026-12-01-a-storage-failure-is-one-kernel-refusal.md)): a failure is a defect only
where right code or a good deploy rules it out
([decision](2026-12-01-a-failure-may-be-a-defect-only-where-right-code-or-a-good-deploy-rules-it-out.md)), and a
database failing is neither. In `catalog/domain` five places read or write the catalog's stores where no person waits:
the `DraftRows`, `ImportBatches` and `ItemRows` projections' writes, and the `CreateItems` and `TakeBackItems` sagas'
reads of what they are to do. Alchemy's blocks there admit no failure: a projection's handler is
`Effect<void, never>`, and an Activity with no error Schema fails with `never`. Benjamin delegated this decision to
the orchestrator (night of 2026-12-01); the orchestrator chose the recommendation. Benjamin can supersede it.

- Question: how do those places carry `StorageUnavailable`?
- Answer: "Named defect (Recommended)". The exception to the rule is named: no person waits, the block admits no
  failure, and the runtime already handles a defect there (a projection's batch is given again; a saga's run is
  handled as Alchemy handles a defect). Each place dies with the `StorageUnavailable` itself
  (`storageInBackground`, `packages/catalog/domain/src/internal/storageInBackground.ts`), so the log names the
  refusal and the step, and the runtime does what it did before the refusal was typed.
- Rejected tonight: a bounded retry inside each step before it dies. A retry policy is a threshold, and a threshold
  is Benjamin's; it stays a later option, which this decision does not rule out.
- Where: the five places above; [reference-grade PLAN](../../../goals/reference-grade/PLAN.md), "Step 6, defects".
- Reverse: a new decision with the retry's bound, or a block that admits the refusal.
