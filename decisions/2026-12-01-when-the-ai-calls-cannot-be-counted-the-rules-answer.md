---
type: Decision
title: "When the day's AI calls cannot be counted, the model is not asked and the rules answer"
date: 2026-12-01
state: answered
governs:
  - apps/inventory/test/server/WorkerFaults.slow.test.ts
  - apps/inventory/src/server/Models.service.ts#ModelAllowanceOverUsage
  - apps/model/src/CallAllowance.adapter.ts#CallAllowanceOverUsage
  - packages/usage/contract/src/Allowance/ModelAllowance.port.ts#uncountedSentence
  - packages/usage/contract/src/Allowance/values/AllowanceAnswer.value.ts#AllowanceAnswer
---

**Decision:** Every AI feature (the table assistant, the suggestions, the check that the key works) takes one of the
day's calls from the usage model before it asks a model (`ModelAllowanceOverUsage`,
`apps/inventory/src/server/Models.service.ts:396`). When the usage model's Worker cannot be reached, or answers with a
fault, the take is an `Effect.orDie` today: the feature's request ends as a 500 and the person reads "Something went
wrong on our side". Step 6 of reference-grade makes a failure a person can meet a typed one. What should the person
meet, and when is it built?

**Answer:** A third allowance answer, `uncounted`, beside `taken` and `usedUp`: the model is not asked, and each asker
answers by its rules. Where a feature has no answer by its rules (the table assistant, the check that the key works),
the person reads:

> The AI calls could not be counted just now, so the model was not asked. Try again in a moment.

It is built in the catalog lane of step 6, which also changes the usage gateway's port, the catalog's allowance port
and its adapter (`packages/catalog/host/src/ModelAllowance.adapter.ts`), held tonight by Alchemy move 3; until then
this one place stays in `apps/inventory/ledgers/or-die.json`. Benjamin delegated this decision to the orchestrator
(night of 2026-12-01); the orchestrator chose the rules answer, the recommendation. Benjamin can supersede it.

**Why:** A count that cannot be reached is not a reason to fail the person's work: the features already have an answer
by their rules for a used-up day, and the model must not be asked when its call was not counted. Rejected: fail as
`AiUnavailable` (the person reads "The model did not answer", with no answer by the rules); build it now (it touches
the catalog's ports while their holder is open).

**Where:** `apps/inventory/src/server/Models.service.ts:396`, `packages/usage/contract/src/Allowance/values/AllowanceAnswer.value.ts`,
`packages/catalog/host/src/ModelAllowance.adapter.ts`, `packages/catalog/domain/src/Answer/values/AllowanceAnswer.value.ts`;
[reference-grade PLAN](../goals/reference-grade/PLAN.md), "Step 6, defects". On `main` at b78b5a46 (2026-12-01). Not
built yet.
