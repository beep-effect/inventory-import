---
type: Decision
title: "Catalog model Activity lines carry the acting operator"
date: 2026-12-12
state: answered
chose: orchestrator
asked: delegated
options:
  - "Carry operator through the catalog model and both projections"
  - "Carry operator through DraftRows only and defer ImportBatches"
  - "Prove direct /api/v1 activity attribution now and file a follow-up for model projections"
recommended: "Carry operator through the catalog model and both projections"
answer: "Carry operator through the catalog model and both projections"
decides: goals/better-auth-plugins#12
---

# Catalog model Activity lines carry the acting operator

**Question.** Live `auth-integration.yml` run `48902545630` on `935e6c4944` failed in Step 12 `trial-operators` with `Prairie activity did not name Trial operator beside Trial reviewer.` `SessionLookupLive` and `SessionIdentityLive` decoded `impersonatorName` cleanly on the Worker, but `POST /api/v1/imports/uploads/:id/finish` routes through `StageUploadOverCatalog` into the Catalog Model (`StageImport` -> `ImportStaged` -> `DraftRows` projection -> `DraftStore.write`). Because `DraftRows` and `ImportBatches` projections run out-of-band without HTTP `ActingOperator`, `actingOperatorName` was always `O.none()`, dropping `operator` on `UploadedAFile`, `MatchedAColumn`, `ReopenedAnImport`, and `RemovedAnImport`, while `ImportBatches` / `importLineRow` / `AuditTrailStore.adapter.ts` left `ConfirmedAnImport` and `TookBackAnImport` (`ImportedItems` and `TookBackAnImport`) without `operator`. Under the [2026-12-05 decision](../../../decisions/2026-12-05-operators-are-a-named-list-and-may-sign-in-as-a-person.md), every Activity line written during a marked operator session must name the operator beside the person. How should Step 12 handle Catalog Model activity attribution?

**Answer.** Carry operator through the catalog model and both projections. Chosen by the orchestrator under Benjamin's delegation while he is away.

**Rationale.** Carrying `operator` on `CatalogActor.Actor` and the six Activity-emitting import events (`ImportStaged`, `ColumnMatched`, `ImportConfirmed`, `ImportTakenBack`, `ImportReopened`, `ImportRemoved`) as `OperatorField` (a bounded plain string wrapped in `emptyWhenLeftOut` with empty `""` and omitted on the wire when absent, per [2026-12-12-operator-is-a-plain-string-on-the-actor.md](./2026-12-12-operator-is-a-plain-string-on-the-actor.md) and [2026-11-30-every-press-carries-the-pressers-name.md](../../../decisions/2026-11-30-every-press-carries-the-pressers-name.md)), and mapping `""` to `O.none()` once at the `DraftRows` -> `DraftStore` and `ImportBatches` -> `importBatchRow` / `importLineRow` -> `ModelLineStore` -> `AuditTrailStore` projection boundaries fulfills the [2026-12-05 decision](../../../decisions/2026-12-05-operators-are-a-named-list-and-may-sign-in-as-a-person.md) across every Activity action while keeping `Import.prove` and `Catalog.verify` free of `Option` branching and ensuring nothing past the projections sees `""`. Existing stored events decode cleanly without `operator` to `""` (projected as `O.none()`), and the generated nullable columns (`importBatchRow.confirmedOperator`, `importBatchRow.takenBackOperator`, `importLineRow.operator`) require no backfill.

**Reversal.** A later decision can adjust how operator attribution is projected if Activity lines move to a single store or event representation.
