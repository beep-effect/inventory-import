---
type: Decision
title: "Actor and import events carry operator as a bounded plain string"
date: 2026-12-12
state: answered
chose: orchestrator
asked: delegated
options:
  - "Re-baseline Import.prove and raise Catalog.verify budget"
  - "Carry operator as an emptyWhenLeftOut bounded string on Actor and the six Import events"
recommended: "Re-baseline Import.prove and raise Catalog.verify budget"
answer: "Carry operator as an emptyWhenLeftOut bounded string on Actor and the six Import events"
decides: goals/better-auth-plugins#12
governs:
  - packages/catalog/domain/src/Actor/Actor.context.ts#Actor
---

# Actor and import events carry operator as a bounded plain string

**Question.** Adding `operator: O.Option<DisplayName>` to `CatalogActor.Actor` and the six Activity-emitting Import events caused `Import.prove` to branch 2x on emitting paths (`StageImport 38 -> 40`, `MatchColumn 50 -> 54`, `ConfirmImport 94 -> 110`, `TakeBackImport 78 -> 86`, `ReopenImport 58 -> 66`, `RemoveImport 50 -> 54`) and caused `Catalog.verify` to truncate at depth 2 (`100,000` sequences). `@alchemy.run/domain`'s `Prove` and `Verify` expose no test-support hook to pin a `RequestContext` field (`Prove.d.ts`, `Verify.d.ts`, `ModelSearch.js:2456`, `Interpreter.js:2180-2194`, `Symbolic.js:356-389,553-563`). Should we re-baseline `Import.prove` and raise `Catalog.verify`'s budget, or carry `operator` as an `emptyWhenLeftOut` bounded string on `Actor` and the six Import events?

**Answer.** Carry `operator` as an `emptyWhenLeftOut` bounded string on `Actor` and the six Import events. Chosen by the orchestrator under Benjamin's delegation while he is away, against the agent's recommendation.

**Rationale.** [2026-11-30-every-press-carries-the-pressers-name.md](../../../decisions/2026-11-30-every-press-carries-the-pressers-name.md) already settled this exact case: an optional field on `Actor` branched every command, grew proof paths, and truncated the depth-3 model search at depth 2; Benjamin chose to stop the branching on `Actor` and explicitly set aside raising prover limits or proving less. Using `OperatorField` (`S.String.check(S.isMaxLength(200))` wrapped in `emptyWhenLeftOut({ empty: "", isEmpty: Str.isEmpty })`) on `Actor` and the six Import events omits the key on the wire when absent, decodes stored events without `operator` to `""`, keeps `Import.prove` at its `38/50/...` baseline and `Catalog.verify` at depth 3 under `100,000` sequences, and maps `""` to `O.none()` via `DisplayName.decodeOption` once at the `DraftRows` and `ImportBatches` projection boundaries so nothing past the projections sees `""`.

**Reversal.** If `@alchemy.run/domain` later preserves uninspected `Option` fields across `.make` without settling, `OperatorField` can be switched back to `O.Option<DisplayName>` with no wire format change.
