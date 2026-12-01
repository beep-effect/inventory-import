---
type: Decision
title: "An operator-fixable deploy or model-Worker failure is a named config error, never a crash or silence"
date: 2026-12-01
state: answered
---

**Decision:** 7 findings where a failure an operator can fix, in deploy or in the model Worker, becomes a crash or is swallowed, for example infra Deployment.config.ts:65: a missing model key, missing preview access or a locked 1Password vault becomes a defect instead of the config error Alchemy prints. An unreadable reference file silently falls back to the committed reference (OpReferences.stack.ts:99), so a deploy can carry the wrong secret reference. The confirm-plan sweep's four retries never fire for D1 failures, and it swallows defects (ConfirmPlanSweep.host.ts:61, :63). Served requests skip the configured logger (Telemetry.layer.ts:115). Apply? Held by the package quality loop; shortlist round 6 ([shortlist](../../../goals/package-quality-loop/shortlist.md), "Deploy errors").

**Answer:** Apply all 7. Fixable refusals print as config errors that name the step. Only NotFound counts as an absent file. Transient D1 failures retry as a tagged step error, and real defects stay visible. I chose; the agent recommended the same.

**Why:** The operator reads what to fix and where; a deploy never carries a wrong secret reference silently, and real defects stay visible. Rejected: Only the infra ones (Leave the model Worker's sweep and logging for later); Decide one by one (Each of the 7 comes back as its own question).

**Where:** `packages/infra/src/OpReferences.stack.ts:99`, `packages/infra/src/OpReferences.stack.ts:122`, `packages/infra/src/internal/Deployment.config.ts:65`, `packages/infra/src/InfraStage.service.ts:103`, `apps/model/src/ConfirmPlanSweep.host.ts:63`, `apps/model/src/ConfirmPlanSweep.host.ts:61`, `apps/model/src/Telemetry.layer.ts:115`, on `main` at 16b14fe6 (2026-12-01). Not built yet.
