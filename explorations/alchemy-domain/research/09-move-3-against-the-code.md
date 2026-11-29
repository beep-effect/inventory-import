---
type: Research
title: Move 3, read against the code
description: The 72 items of move 3 of the Alchemy domain uptake goal read against the code at cd64167d on 2026-11-29, with a build order in layers, what is stale in each item since 2026-11-26, the questions that are Benjamin's, what needs a stage of his, and where the move meets the module-kinds-everywhere goal.
---

# Move 3, read against today's code

Read-only pass on branch `feat/alchemy-domain-uptake` at `cd64167d`, 2026-11-29. No source file, test, lock or
document of the repository was changed. Nothing was run but `git`, `grep`, `wc` and `ls`: no proof, no test, no slow
suite.

Answered the same day ([DECISIONS](../DECISIONS.md), "Move 3 opens"): Q1 (decision 56, a workflow with D1), Q2
(three `/api/v1` endpoints), Q8 (both Workers under `alchemy dev`) and the order of section 5 (catalog-04,
catalog-11 and web-16 now, the rest of L0 after module-kinds' steps 13, 14, 16 and 7). The other questions are
open.

The 72 items: access-05, catalog-02 to 30, host-14 to 23, tests-15 to 26, web-09 to 28
(`goals/alchemy-domain-uptake/INVENTORY.md`). Sizes add up to the PLAN's 11 S, 32 M, 23 L, 6 XL.

## 0. What changed under all 72 since 2026-11-26

These hold for every item and are not repeated in section 2.

- **The library moved twice.** The pin is `449ba5c` (`vendor/alchemy/README.md:15`), after `e1c3e6d` and `32b476f`.
  Every `node_modules/@alchemy.run/domain/src/<File>.ts:<line>` an item cites is stale (one checked:
  `MissingWorkflowEngine` is raised at `Model.ts:999`, the items say `:942`). Each API is read again in the installed
  source when its brief is written. Five patches are carried (`01`, `03`, `04`, `05`, `06`), not two.
- **Two library modules are newer than research 08 and the brief**: `EffectUI.ts` (936 lines, a client for
  `@effect/ui`, an optional peer that is not installed) and `FanOut.ts` (676 lines, marked `@internal`: the backfill's
  own machinery, not a block to use). `EffectUI` is a question for him (section 3, Q15).
- **"The brief is not signed" is stale** in all 72: signed 2026-11-26.
- **"Host not there until move 2" is stale**: `apps/model` hosts `Usage` on Durable Objects, with D1
  (`apps/model/src/Database.ts`), the session, retention, telemetry; `@alchemy.run/better-auth` is pinned and
  `@alchemy.run/test` is npm's build; the harness runs beside `apps/inventory/test/stack/Stack.slow.test.ts`.
- **The model's files were split.** `Import.aggregate.ts` is 146 lines, a listing. Every `Import.aggregate.ts:<n>`,
  `Row.aggregate.ts:<n>`, `Group.aggregate.ts:<n>`, `Review/*.decision.ts:<n>` and `Actor.context.ts:36/38` in an item
  is stale (39 citations of `Import.aggregate.ts` alone point past its end). Today: a command with its `decide` in
  `Import/commands/<Tag>.command.ts` or `Review/<Tag>.command.ts`; an event with its `evolve` in
  `Import/events/<Tag>.event.ts`, `Row/<Tag>.event.ts`, `Group/<Tag>.event.ts`; states in `<Noun>.state.ts`; rules of
  a step in `<Noun>.transition.ts` and `Review/<Decision>.transition.ts`; shared refusals in `Import/Import.rejection.ts`
  and `Review/Review.rejection.ts`; `CatalogApi` in `Catalog.api.ts`; `Session` in `Actor/Session.middleware.ts`.
- **`Imports.handler.ts`, `Catalog.memory.ts`, `ReviewDraft.rules.ts`, `Draft.machine.ts`, `SayError.controller.ts`
  changed** (326, 193, 254, 111 and 225 lines): their line numbers in items are stale. `ImportStore.adapter.ts`
  changed 5 lines and the migrations not at all: those citations are probably still right (not opened one by one).
- **The Apis' names.** Usage's are `UsageMemberApi` (`UsageMember.api.ts`) and `UsageServerApi` (`Usage.api.ts`),
  one Api to a `.api.ts` file (the registry's `api` row is `alone`). Every item's `MemberApi` and `ServerApi` "in
  `Catalog.model.ts`" becomes, by that precedent, `CatalogMemberApi` in `CatalogMember.api.ts` and `CatalogServerApi`
  in `CatalogServer.api.ts` (names proposed), with export keys as usage has (`./MemberApi`, `./ServerApi`).
- **A block's Live is in the block's file** (module-taxonomy decision 9b) and reaches a store through a `.port.ts` in
  the model; the D1 Layer is an `.adapter.ts` in `packages/catalog/host`. **The Layer that merges every Live is in
  `Catalog.model.ts`** (decision 13). Items that say "its Layer in the host" or "`CatalogHandlers` in the host" are
  stale on that.
- **Modules are by subject** (decision 9a; the placement table of `explorations/module-taxonomy/BRIEF.md`):
  `Import/ImportStatus.view.ts`; `Draft/` holds `DraftRows.projection.ts`, `DraftStore.port.ts`,
  `ImportActs.stream.ts`, `ImportReview.query.ts`, `MySteps.query.ts`, `ImportResultCounts.query.ts`; `Item/` holds
  the `Item` aggregate, `ItemRows.projection.ts`, `CreateItems.saga.ts`. Items put most of these in `Import/` or
  `Review/`.
- **Every new model file another package reads needs an export key** in `packages/catalog/model/package.json` (58
  hand-written keys today), and every new file a block imports must be an input in `packages/catalog/model/turbo.json`
  (`laws model-inputs`).
- **A projection, policy, saga and external system are closed to a web package** (`Kinds.schema.ts`, decision 24): a
  screen test may not import `DraftRows`; it reads the view, the queries and the stream.
- **A test reads a block file as a namespace** (decision 25f; `StageImport.Command`, `ImportStaged.Event`). The law
  does not hold tests yet (module-kinds step 20); new stories are written that way from the start.

## 1. Build order

Layers. An item is in the earliest layer where all it needs exists. "Mem" is the memory host and Node tests only;
"D1" is a local slow test; "dev" is `bun run dev:alchemy`.

| Layer | What it is | Items |
| --- | --- | --- |
| L0 | Model, contract and the review region, in memory, needing only move 2 | catalog-02, catalog-04, catalog-11, catalog-14, web-16, web-17 (the region's half), web-22 (the model's half) |
| L1 | The read side and the reactions, in memory on memory ports | catalog-07, 08, 09, 10, 12, 13, 15, 18, 22, 23, 28, 29, access-05, host-15, host-23, tests-17, tests-18, web-18 |
| L2 | D1 behind the ports, and the handlers that read D1 first | host-16, catalog-05, 16, 17, 19, 20, 21, 24, 25, host-18, host-21, host-22, tests-19, 22, 23, 24, 25 |
| L3 | Hosted, under `dev:alchemy` | host-14, host-17, host-20, tests-20 |
| L4 | The screens | web-09 to 15, web-19, 20, 21, 23 to 28, catalog-03, tests-26 |
| L5 | What leaves once nothing calls it | catalog-06 (the endpoint), catalog-30, host-19, tests-15, tests-16 |
| L6 | His stage | tests-21 |
| Held | Against an answered decision | catalog-26, catalog-27 |

Counts: 7, 18, 17, 4, 18, 5, 1, 2.

### L0: buildable now

| Item | Size | Needs | Touches (existing) and creates (registry's home) | Already on main |
| --- | --- | --- | --- | --- |
| catalog-02 | S | Q5 for the columns' text only; the row's and group's texts need nothing | `packages/catalog/model`: edits `Review/Mapping.rules.ts`; creates the codecs as `.schema.ts` files (see section 2), a property test. `packages/catalog/contract`: `test/StoredBytes.test.ts`, `Import/Decision.payload.ts` (`flagsOf`) | The four bounded texts in `Review/Change.schema.ts`; the contract's `S.fromJsonString(RowDecision)` |
| catalog-04 | S | nothing to declare the two Apis; Q2 for which list take-back, remove and `RecordSuggestion` are in | creates `CatalogMember.api.ts`, `CatalogServer.api.ts`, a test; edits `package.json` (two keys), `test/Catalog.verify.test.ts` (`apis`) | `Catalog.api.ts` (`CatalogApi`); `Session` on every command; `test/CatalogApi.api.test.ts` sends each served command as nobody, a viewer and another organization's member; usage's two Apis as the pattern |
| catalog-11 | M | nothing | creates `Import/ImportStatus.view.ts` with its `validate` Live; edits `Catalog.model.ts` (`views`, the merged Live), the member Api, `test/Tutorial.test.ts` (part 2 turns red the day a view is declared and is rewritten then), a story, `package.json`, the lock if a rule's text changes | `ImportNotFound` (404) and `NotPermitted` (403) in `Import/Import.rejection.ts`; `AllowanceToday.view.ts` with `validate` over `SessionLookup` as the pattern; `lazy` and `telemetry: { views }` in `apps/model/src/UsageHost.ts` |
| catalog-14 | M | Q13 only for the seeds; the version's shape is settled with catalog-15 | creates in `Item/`: `Item.aggregate.ts` (a listing), `Item.state.ts`, `Item.transition.ts`, four `<Tag>.command.ts`, four `<Tag>.event.ts`, `ItemEvent.union.ts`, a rejection; `test/Item.prove.test.ts`, `Item.story.test.ts`, mutants; edits `Catalog.model.ts`, `test/Catalog.lock.json` (once), `turbo.json`, `package.json` | Nothing of `Item` as an aggregate. `Item/` holds `ItemStore.port.ts`, `ItemEdit.rules.ts`, `ItemSearch.rules.ts`, `Items.handler.ts` |
| web-16 | S | nothing for `edits`; Q12 for the two lists | `packages/catalog/contract`: `Import/Decision.payload.ts`, `test/Decision.property.test.ts` | `sameDecision`; the property file exists |
| web-17 | XL | nothing for the region's half; the catalog's half needs web-19, web-22, web-23 | `packages/review`: `ReviewDraft.rules.ts`, `ReviewRegion.atoms.ts`, `ReviewRegion.types.ts`, `test/ReviewRegion.atoms.test.ts` | `packages/catalog/web/test/ReviewModelFold.fold.test.ts` already turns presses into the model's commands, inside the test |
| web-22 | L | nothing for the model's half; the web half needs catalog-10, 12 and web-19 | creates `packages/catalog/model/src/Review/ReviewFold.rules.ts`; edits `packages/catalog/web/test/ReviewModelFold.fold.test.ts` (loses its own `Patch`, `applyPatch`, `fold`), `package.json`; later `packages/catalog/web/src/Draft.machine.ts`, `ReviewDraft.atoms.ts` | The fold lives in the fold test today |

One more piece can start in L0 though its item closes in L5: **catalog-06's model half**, a `reply` on the four
act commands (`Review/DecideRow.command.ts`, `UndoRowStep.command.ts`, `DecideGroup.command.ts`,
`UndoGroup.command.ts` and the four `*.decision.ts` listings). No command declares a `reply` today (searched). It
changes four decisions the lock holds: `prove` is run and the path counts stated (today Deciding 152, Undoing 138,
DecidingGroup 22, UndoingGroup 38, by the PLAN).

### L1: the read side and the reactions, in memory

| Item | Size | Needs | Touches and creates | Already on main |
| --- | --- | --- | --- | --- |
| catalog-29 | S | catalog-11 | `Import/ImportStatus.view.ts` (`computed`), a story | `inForce` is exported from `Group/Group.state.ts:100` |
| catalog-07 | L | catalog-02; Q5; its screen half is web-24 | `Import/commands/MatchColumn.command.ts` only if Q5 adds a rule; an Api test; later `Imports.handler.ts`, `Catalog.contract.ts`, `ImportStore.port.ts`, `Catalog.memory.ts` lose `matchColumn` | `MatchColumn`, `ColumnMatched`, `MatchedSince`, `ConfirmedSince` with stories |
| catalog-08 | M | catalog-02, catalog-07's codec | rewrites `Import/Rematch.rules.ts`; `test/MatchTakeBacks.test.ts`, `test/StaleDecisions.test.ts` | `Rematch.rules.ts` (886 lines) with `takenBackOfMatch`, `comparisonsChanged`, `withoutStaleDecisions` |
| catalog-09 | XL | catalog-02, 04, 08; Q6 for the audit line's name; the order of a group act's two events is designed here | creates `Draft/DraftRows.projection.ts` (declaration and Live), `Draft/DraftStore.port.ts`, a memory Layer for tests; later `packages/catalog/host/src/DraftStore.adapter.ts`; edits `Catalog.model.ts`, `package.json`, `turbo.json`; maybe `Group/GroupUndone.event.ts` (an optional `importId`) | Nothing. The SQL it takes over is in `ImportStore.adapter.ts` (`decide`, `matchColumn`) |
| catalog-10 | L | catalog-09 | creates `Draft/ImportActs.stream.ts` with its `validate`; edits `DraftRows` (`writes`), the member Api, `Catalog.model.ts` | Nothing |
| catalog-12 | L | catalog-09 | creates `Draft/ImportReview.query.ts` with its handler; edits the member Api, `Catalog.model.ts`; reads through `DraftStore` and `SuggestionStore` ports | `reviewOf` and `viewWith` in `Imports.handler.ts`; `ConsistencyTimeout` has its words (built at web-07) |
| catalog-13 | M | catalog-09, host-16 for D1; Q11 for order and Redo | creates `Draft/MySteps.query.ts` | The model's `seal` and levels (`Row/Level.schema.ts`) |
| catalog-15 | M | catalog-14 | creates `Item/ItemRows.projection.ts`, `Item/ItemRowStore.port.ts` (name proposed), later a host adapter; edits `Catalog.model.ts` | `internal/itemRow.ts`, `internal/importRows.ts` in the host |
| catalog-23 | M | catalog-14, 18; the rule settles it (section 3) and Q3 gives the sentence | creates `Import/commands/MarkItemsWritten.command.ts`, `Import/events/ItemsWritten.event.ts`; edits `ImportCommand.union.ts`, `ImportEvent.union.ts`, `Import.state.ts`, `Import.transition.ts`, `Import.aggregate.ts`, `commands/TakeBackImport.command.ts`, `events/ImportConfirmed.event.ts` (the plan's id), the lock, mutants | Nothing; `ImportConfirmed` holds no plan id |
| catalog-18 | XL | catalog-14, 15, 16 (the plan), 04 | creates `Item/CreateItems.saga.ts`, a plan port, the policy that starts it (`<Name>.policy.ts`); edits `Catalog.model.ts`; `test/Tutorial.test.ts` part 3 turns red at the first policy | Nothing. The memory host brings a workflow engine, so its story needs no host |
| catalog-22 | L | catalog-14, 15, 18; Q9 for the second saga's name | creates in `Item/`: a policy file and `TakeBackItems.saga.ts` (proposed) | Nothing |
| catalog-28 | M | a scratchpad proof first; built as one with access-05 | see access-05 | Nothing |
| access-05 | M | Q6 for the line's name only; a scratchpad proof that the prover reads an optional second request context | creates `Actor/Agent.context.ts`; edits `Import/commands/RecordSuggestion.command.ts`, `Import/events/SuggestionRecorded.event.ts`, `Suggestion/Suggestions.handler.ts`, the lock, mutants | The kernel's `CurrentAgent`, `asAgent`, `AgentRun`; access-03's role refusal |
| host-15 | L | grows with each of catalog-09 to 22 | `Catalog.model.ts` (the merged Live, decision 13); a test that builds `Catalog.layer(...)` on `Domain.InMemory` | `apps/model/test/Models.test.ts` does this for `Usage` (tests-08) |
| host-23 | S | the first policy (catalog-18 or 22) | the policy files' `toLayer(..., { retry })` | Nothing; no policy exists |
| tests-18 | M | catalog-10, 11, 12 | `packages/catalog/web/test/ReviewModelFold.fold.test.ts`; a `predict` property | The fold test |
| tests-17 | L | web-19 (rewritten with it), catalog-09 to 12 with memory Layers | `packages/catalog/web/test/support/draftWorld.ts` (1,876 lines), `Draft.machine.test.ts` | `packages/catalog/model/test/session.ts` (`sessionAs`, `noSession`); usage's `test/inProcess.ts` as the pattern |
| web-18 | L | web-17; Q4 | `packages/catalog/model/src/Review/Review.rules.ts` (the rivals' rule), `packages/review/src/ReviewDraft.rules.ts` (`keep`), tests of both | Today's rule at `Review.rules.ts` |

### L2: D1 behind the ports, and the handlers

| Item | Size | Needs | Touches and creates | Already on main |
| --- | --- | --- | --- | --- |
| host-16 | M | the columns catalog-09, 15, 16 and 17 settle; Q1 only for whether plans are swept | creates `apps/inventory/migrations/0009_*.sql`; `test/server/Tenancy.slow.test.ts` | Eight migrations, unchanged since the inventory; move 2 added none |
| catalog-05 | M | catalog-02, 04, 09 | `packages/catalog/model/src/Import/Imports.handler.ts` (`finishUpload`), `ImportStore.port.ts`, `packages/catalog/host/src/ImportStore.adapter.ts`, `apps/inventory/src/server/Models.ts` (a catalog server client) | `StageImport`, `ImportStaged`, `AlreadyStaged` with stories; "an id another organization used" is answered (today's not-found sentence) |
| catalog-16 | L | catalog-09, 04; Q2; Q1 for the sweep only | `Imports.handler.ts` (`commit`), `Confirm/Confirm.rules.ts` (the digest), `Catalog.contract.ts`, `Import/Decision.payload.ts`, a plan port and its adapter | `ConfirmImport` with `ReviewMovedOn`, `PlanBehind`, `NotWhatWasShown` and stories |
| catalog-17 | L | catalog-14, 15, 16, 18; Q6, Q7, Q9 | creates the projection (`ImportBatches`, proposed) and its port; host adapter from `ImportStore.adapter.ts`'s `commit` and `takeBack`, `internal/auditLine.ts` | The two D1 batches |
| catalog-19 | L | catalog-17; Q7 | creates `Draft/ImportResultCounts.query.ts`; reads SQL that stays in the host | `findOutcomes`, `findBatches`, `findFixed` in the adapter |
| catalog-20 | M | Q2, Q7; catalog-23 before its handler | `Imports.handler.ts` (`takeBack`), `ImportStore.port.ts` (two counts), `Catalog.contract.ts` | `TakeBackImport`, `NotImported`, `MoreKeptThanInForce` with stories |
| catalog-21 | M | catalog-15, 17; Q9 | creates `TakeBackPreview.query.ts` (name and module proposed) | `takeBackState` in the adapter |
| catalog-24 | M | catalog-09; Q2 for remove's route | `Imports.handler.ts` (`remove`, `reopen`), `DraftRows` | `ReopenImport`, `RemoveImport`, `NotClosed`, `HasItemsInForce` with stories |
| catalog-25 | M | Q1 (decision 56) | by its answer: a workflow in `apps/inventory/src/server`, or `Import/commands/ForgetPlan.command.ts` | Nothing |
| host-18 | L | catalog-04, 09, 16, 20, 23, 24; Q2 | `Imports.handler.ts`, `apps/inventory/src/server/Models.ts`, `handlers.ts`, `App.ts` | `Models` and `ModelAllowanceOverUsage` send `TakeCall` as the signed-in person with the cookie carried; the harness saw the cookie arrive |
| host-21 | S | host-18 | a helper beside `apps/inventory/src/server/Models.ts`; a spans test | `apps/model/test/Spans.test.ts`, `traceContextHeld` |
| host-22 | S | catalog-05 | `Imports.handler.ts` (the table read), `ImportStore.adapter.ts` | The reads |
| tests-19 | L | catalog-09, 15, 16, 17, 18, 19 | `apps/inventory/test/server/Imports.slow.test.ts`, `TakeBack.slow.test.ts`, `LongReasons.slow.test.ts`, `support/` | The three slow files |
| tests-22 | M | catalog-16, 17 | `test/server/ConfirmRevision.slow.test.ts` | Its stories are in `Review.story.test.ts` |
| tests-23 | L | catalog-07, 08 | `test/server/Rematch.slow.test.ts`, `StaleAccepts.slow.test.ts`, `packages/catalog/model/test/MatchTakeBacks.test.ts` | The `MatchedSince` stories |
| tests-24 | S | catalog-17, 19 | `test/server/LongReasons.slow.test.ts` | The three cases |
| tests-25 | M | catalog-05, 16, 17, 19, 20 | `test/server/ImportsTwin.test.ts` | The file, on the twins |

### L3: hosted

| Item | Size | Needs | Touches and creates | Already on main |
| --- | --- | --- | --- | --- |
| host-14 | XL | host-15 and the blocks it merges; Q9 for the address | `apps/model/src/Models.ts` (`modelsOn`, `workerOn` name `usageWorker` alone), `ModelRoutes.ts` (one member prefix, usage's), a new `apps/model/src/CatalogHost.ts` beside `UsageHost.ts`; `apps/inventory/src/server/Models.ts`, `ModelRoute.ts`; `packages/catalog/host/src/Catalog.host.ts` (`CatalogLive`); the harness test | The Worker, its platform, D1, session, retention, telemetry; the comments in `Models.ts` and `UsageHost.ts` already name the catalog at move 3 |
| host-17 | L | catalog-18 | probably no stack edit (the platform Layer declares each saga's class); a harness test | `layerDurableObjects` in `apps/model`; the two-Worker stack |
| host-20 | S | catalog-09, 15 | a slow test that runs a projection at version n then n+1 | `apps/model/src/BackfillWait.ts`, `infra plan-check` |
| tests-20 | M | host-14 | beside `apps/inventory/test/stack/Stack.slow.test.ts` | The harness for `Usage` (tests-13) |

### L4: the screens

| Item | Size | Needs | Touches | Already on main |
| --- | --- | --- | --- | --- |
| web-09 | M | catalog-04, host-14; Q2, Q9 | `apps/inventory/src/web/lib/models.ts`, `packages/catalog/web/src/Catalog.runtime.ts` | `usageClientOver`, `UsageSessionClient`, `usageAtoms`, `makeModelAtoms` |
| web-10 | M | catalog-12 | `packages/client/src/Model.atoms.ts` (receipts kept per member) | The kit's `command` asks its `reactivityKeys` again; it keeps no receipt |
| web-11 | M | catalog-11 | `packages/client/src/Optimistic.atoms.ts`, `Model.atoms.ts` | The command id half is built (web-01: `Sent.commandId`, resent unchanged). `predict` is used nowhere (searched) |
| web-12 | L | catalog-10, 11, 12, web-09 | `packages/catalog/web/src/Imports.atoms.ts`, `ReviewDraft.atoms.ts` | `watched` and reconnection in the kit (web-04, web-05) |
| web-13 | S | web-12 | `Imports.atoms.ts`, `ReviewDraft.atoms.ts` | `refusedForWantOfAMember`, `askWhoIsSignedIn` (web-06) |
| web-14 | S | web-12 | `packages/client/src/Early.runtime.ts`, the app's preload | `Early.runtime.ts` |
| web-15 | M | web-12, catalog-09; Q2 | `Imports.atoms.ts` | `ConsistencyTimeout`'s words |
| web-19 | XL | web-17, web-21, catalog-10, 12, 13 | `packages/catalog/web/src/Draft.machine.ts` (2,257 lines), `Draft.atoms.ts`, `internal/storedWaiting.ts`; Q14 | The machine |
| web-20 | M | web-23, catalog-13; Q14 | `packages/review/src/SavedProgress.schema.ts`, `SavedProgress.hook.ts`, `test/DraftFormat.test.ts`; `docs/standards/saved-progress.md`, `undo.md` | Version 1 |
| web-21 | M | web-19; Q3 | a new file in `packages/catalog/web/src` (see section 2 for its ending) | The four commands' `rejects` |
| web-23 | L | web-17, catalog-13; Q11 | `packages/review/src/ReviewDraft.rules.ts`, `ReviewRegion.atoms.ts`, `ReviewRegion.types.ts` | The stacks in `ReviewState` |
| web-24 | M | catalog-02, 07, 11, web-11; Q5 | `Imports.atoms.ts`, `MatchStep.screen.tsx` | `matchColumn` over HTTP |
| web-25 | M | catalog-11, 24, 20; Q2 | `Imports.atoms.ts`, `ResultStep.screen.tsx`, `UploadStep.screen.tsx` | The three writes over HTTP |
| web-26 | M | web-19, web-22, catalog-16; Q2 | `Draft.machine.ts`, `ReviewDraft.atoms.ts`, `test/ConfirmDraft.test.ts` | `ConfirmPressed` in the machine |
| web-27 | M | catalog-11, 18, 23; Q2, Q7 | `ReviewDraft.atoms.ts`, `ResultStep.screen.tsx` | Nothing |
| web-28 | M | catalog-19; Q2, Q7 | `ResultStep.screen.tsx`, `internal/result.ts` | Nothing |
| catalog-03 | M | catalog-04; Q3 | a words table in `packages/catalog/web/src`; `apps/inventory/test/web/refusals.test.ts` | `installRejectionSentences` (web-07) refuses, at the type-check, a tag with no words; 403 and 404 are on `NotPermitted` and `ImportNotFound` |
| tests-26 | M | web-09 | `apps/inventory/test/web/session.test.ts` | `packages/client` `Model.atoms.test.ts` (tests-11) holds the kit's half |

### L5 and L6

| Item | Size | Needs | Touches |
| --- | --- | --- | --- |
| catalog-06 | L | web-19 sends the four commands | `Catalog.contract.ts`, `Import/Decision.payload.ts` (`SaveRequest`, `DecisionDelta`), `Imports.handler.ts` (`decide`, `saveChecked`), `ImportStore.port.ts`, `ImportStore.adapter.ts`, `Catalog.memory.ts`, `contract/test/DecisionBounds.test.ts` |
| catalog-30 | L | catalog-06 | deletes `Import/Waited.rules.ts`, `test/WaitedRows.test.ts`, `WaitedRows.property.test.ts`, `apps/inventory/test/server/WaitedRows.slow.test.ts`; `Imports.handler.ts` |
| host-19 | L | every L4 item; Q2 | `packages/catalog/contract/src/Catalog.contract.ts`, `apps/inventory/src/api/v1/Api.ts`, `src/server/App.ts`, `handlers.ts`, `packages/catalog/host/src/Catalog.http.ts` |
| tests-15 | L | catalog-05, 06, 07, 16, 20, 24; Q3 | `packages/catalog/model/src/Catalog.memory.ts` (about 800 lines go), `test/Endpoints.test.ts`, `test/support.ts` |
| tests-16 | L | catalog-06, 07, 08, 16 | `apps/inventory/test/server/MatchAtomic.slow.test.ts`, `ConfirmRevision.slow.test.ts`, `WaitedRows.slow.test.ts` and others (67 cases, by the item) |
| tests-21 | M | host-14, the whole flow; his deploy; Q16 | a root `test/integ.slow.test.ts` |

### Held

- **catalog-26** (L): dropping the twelve name columns. Needs a new decision; it is one option of Q6.
- **catalog-27** (XL): sealing a group's rows. Against his answer to 39; Q17.

## 2. Stale since 2026-11-26, item by item

Only what section 0 does not already say. An item not listed matches, apart from line numbers.

- **access-05**: `RecordSuggestion` is `Import/commands/RecordSuggestion.command.ts` and `SuggestionRecorded`
  `Import/events/SuggestionRecorded.event.ts`. "Needs access#3" is met: access-03 is built. Its proposed
  `Actor/Agent.context.ts` is the registry's home (one request context to a `.context.ts`). The prover's limit on a
  context from another package is reported lifted at this pin and not re-tried (tests-42).
- **catalog-02**: `Review/Columns.codec.ts` has an ending the registry does not know. A codec is a value schema:
  `.schema.ts` today, and `values/<Name>.value.ts` once module-kinds steps 13 and 14 land (which move
  `Review/Change.schema.ts` first). The name `columnsOf` is taken (`Import/Rematch.rules.ts:51`, another meaning).
- **catalog-03**: the model has 25 `Domain.Rejection`s today, not 24 (6 in `Import.rejection.ts`, 5 in
  `Review.rejection.ts`, 14 in command files). The installer is `installRejectionSentences`, a typed record that
  already fails the type-check on a missing tag, so half of its "Fails without it" is built. The model has its own
  `ImportNotFound`; "a read lists the contract's existing `ImportNotFound`" no longer applies.
- **catalog-04**: one Api to a file, not both "in `Catalog.model.ts`"; `CatalogApi` moved to `Catalog.api.ts`. The
  Api test already takes its cases from the Api's own list.
- **catalog-05**: `ImportStaged` holds `organizationId`, `rows`, `columns`, `by` today (no file name, no column
  count), which matters to Q5. "An id another organization used" is answered.
- **catalog-06**: the commands' inputs are in `Review/<Tag>.command.ts`; a decision's file is a listing, so where a
  decision's `reply` function is written (the command's file, by the shape) is read in the installed source first.
  Mutants name files and anchors: a changed line is carried.
- **catalog-07**: as catalog-02 for the codec's home; `MatchColumn` is `Import/commands/MatchColumn.command.ts`.
- **catalog-08**: `Rematch.rules.ts` changed (34 lines). It is one of the 17 `.rules.ts` files module-kinds step 11
  renames.
- **catalog-09**: home is `Draft/DraftRows.projection.ts` with its Live in the file, the port `Draft/DraftStore.port.ts`
  in the model and the D1 Layer `DraftStore.adapter.ts` in the host; not `Import/` and not "its Layer in the host".
- **catalog-10**: `Draft/ImportActs.stream.ts`, its `validate` in the file.
- **catalog-11**: "His: which refusal a member of another organization reads" is answered (2026-11-27: today's
  not-found sentence, 404; the role is checked before the organization). The view is keyed by its one aggregate, so
  it can be named `lazy` as `AllowanceToday` is (host-11), and the catalog's views are the ones to trace off
  (host-13's note in `UsageHost.ts`).
- **catalog-12**: `Draft/ImportReview.query.ts`; its refusals are the model's own. "The reads stay `ImportStore`'s"
  meets the taxonomy's `DraftStore.port.ts`: which port the query reads through is settled with catalog-09.
  `ConsistencyTimeout` has its words.
- **catalog-13**: `Draft/MySteps.query.ts`, not `Review/`.
- **catalog-14**: `Item.aggregate.ts` is a listing; state, rules, each command and each event are files of their
  kind. Four commands and four events sit flat today (`block-files` refuses a folder of five or fewer) and in
  `Item/commands/` and `Item/events/` once module-kinds step 16 lands. Its values are `.schema.ts` today.
- **catalog-15**: its Live is in `Item/ItemRows.projection.ts`; the port is a `.port.ts` in the model.
- **catalog-16**: `Change` and `Digest` moved lines in `Review/Change.schema.ts` (+8). "A handler that runs inside
  the model's Layer" now has a concrete second home: the model's Worker binds D1 (`apps/model/src/Database.ts`).
- **catalog-17**: the taxonomy's placement table has no `ImportBatches`; a fourth projection is a point of Q9.
- **catalog-18**: home `Item/CreateItems.saga.ts` matches. The library now has a fan-out for very large sets, but it
  is internal: not a block for this saga.
- **catalog-19**: `Draft/ImportResultCounts.query.ts`, not `Import/`.
- **catalog-21**: its module is not in the taxonomy's table ("to name").
- **catalog-22**: one policy to a `.policy.ts`, one saga to a `.saga.ts`, in `Item/`. The first policy turns
  `test/Tutorial.test.ts` part 3 red.
- **catalog-23**: the new command and event are files in `Import/commands/` and `Import/events/`, joined in the two
  union files; the state field in `Import.state.ts`, the rule in `Import.transition.ts`.
- **catalog-27**: `Domain.Sealed` values go in `.sealed.ts` files, one to a file (decision 11a), not in
  `Review/Change.schema.ts`; `VaultLive` is provided where the model is hosted.
- **catalog-28**: its shape (a) puts a second request context "beside `CurrentActor` in `Actor/Actor.context.ts`";
  the registry gives it its own file. It is the same build as access-05: one brief, not two.
- **catalog-29**: `inForce` is no longer a private function of `Catalog.model.ts`; it is exported from
  `Group/Group.state.ts`.
- **host-14**: "the catalog host exports the model's Layer" does not match what move 2 built: the merged Live is in
  the model (decision 13), and a model is hosted in `apps/model/src` (`UsageHost.ts`). `packages/catalog/host`
  keeps the adapters. The Worker's routes serve one model (`/member` is usage's): a second model needs its own
  prefix (Q9). `ModelAllowanceViaAccess` is `ModelAllowanceViaUsage`.
- **host-15**: `CatalogHandlers` is the merged Live in `Catalog.model.ts`. `Catalog.handlers.ts` and
  `Catalog.ports.ts` stay for what stays HTTP.
- **host-16**: there is no allowance migration from move 2; the next file is `0009`. Staging is "wiped like a
  preview" (2026-11-26), so no stage he keeps has applied the eight.
- **host-17**: "the stack is one D1 database and one Worker" is stale: the model's Worker and its platform exist.
  What is left is the first saga and its harness test.
- **host-18**: "not verified: that a request forwarded over the service binding keeps the session cookie" was seen
  under `alchemy dev` at move 2 (the harness: a call with the site's cookie is taken as that member). Not seen on a
  deploy.
- **host-20**: staging's answer means nothing is rebuilt on a stage yet; the slow test is local.
- **tests-15**: `Catalog.memory.ts` is 1,942 lines.
- **tests-17**: the session Layer it needs exists for the model's tests (`test/session.ts`).
- **tests-20**: its file is not `apps/inventory/test/server/CatalogBinding.slow.test.ts`; his answer of 2026-11-26
  puts a harness test beside the stack test. It sends `StageImport` "through `MemberApi`", which catalog-04 gives to
  the server Api.
- **tests-21**: "send the confirm through `MemberApi`" contradicts catalog-04 the same way.
- **tests-25**: same: `StageImport`, `ConfirmImport` and `TakeBackImport` are the server Api's.
- **web-09**: the page's wiring of a model's client is in `apps/inventory/src/web/lib/models.ts` (the session's
  client half, required since 2026-11-28; the member's id in the socket's address), not only `Catalog.runtime.ts`.
- **web-11**: the command id is made by the kit already (the kernel's `RequestId`); what is left is `predict`.
- **web-13**: "how long a tab may go on receiving after the session switched" is answered: one minute at most
  (2026-11-26).
- **web-21**: a pure function file in a web package cannot end `.rules.ts` (held by contract and model only). It is
  an `internal/` file, or the queue's outcomes are a `.state.ts` (a tagged union with the functions over it).
- **web-22**: `Review/ReviewFold.rules.ts` is a new `.rules.ts` while module-kinds steps 4 and 11 decide what that
  ending means.
- **web-17, web-19**: the commands' inputs they cite (`Deciding.decision.ts:111-128` and the like) are in the four
  `Review/<Tag>.command.ts` files.

## 3. Questions that are Benjamin's

### The numbered open decision that belongs to move 3

**Q1. Decision 56: are workflows only the sagas, or also an Effect workflow on the Worker that has D1?** The brief
dates it "moves 3 to 5" because move 3 is where a confirm's plan is first staged in D1 (decision 18) and can be left
behind. No other open number is move 3's: 42 is the Items page (move 4), 43 and 44 the suggestion pass (move 5), 21a
people (move 6), 50 and 51 tools (move 9), though items of move 3 mention 42, 43, 44 and 50 in passing.

1. Also a workflow on the Worker that has D1, which sweeps plans no confirm names (recommended: the brief's own, and
   the sweep needs D1; the model gains no command).
2. Only the model's blocks: a scheduled `ForgetPlan` on `Import`, which costs a command, an event, paths and a lock
   change.
3. No sweep at move 3: the handler deletes a refused plan at once and a cut request's plan stays until a later move.

With it, a number nobody has given: how long an unused plan is kept.
Blocks 1 item wholly (catalog-25) and parts of 5 (catalog-16, host-16, host-17, host-18, tests-19).

### New questions

**Q2. Which call does a browser make for Confirm, Take back and Remove?** Decision 31's list of what stays HTTP names
none of them; "The contract and the ports" gives each a handler that reads D1 and then sends through the server Api,
which a browser never reaches.

1. Three HTTP endpoints stay on `/api/v1` with new, smaller payloads (`seen`, `shown`, a command id); their handlers
   read D1 and send the command (recommended: it is what the brief's contract table says, and `SameOrigin` and the
   role check are already in front of them; decision 31's list gains three lines).
2. The handlers run in the model's Worker, which binds D1 and holds the projection's progress, behind the site's
   forwarding route.
3. The browser sends a command on the member Api and a reaction does the D1 work after; this adds commands and
   events the brief does not have.

With it: `RecordSuggestion` on the server Api until move 5 (recommended; its sender is the suggest handler).
Blocks 17: catalog-04, 16, 20, 24, host-18, 19, 21, web-09, 11, 15, 25, 26, 27, 28, tests-19, 22, 25.

**Q3. The words for the model's 25 refusals.** Today's nine sentences were written for nine errors. Eleven tags have
no sentence of their own (`PlanBehind`, `CountsDoNotAddUp`, `GroupedAfter`, `HistoryEnds`, `NotWhatWasUnder`,
`StepTaken`, `NotYourStep`, `DecidedBeforeTheConfirm`, `NoLongerThere`, `AlreadyStaged`, `MoreKeptThanInForce`), and
five more points need words: a second confirm (`NotOpen` where today reads `AlreadyImported`), a second take-back
(`NotImported`), a take-back while items are written, an act that timed out waiting on a busy import (today's
`DraftBusy` sentence), and each refusal the queue shows.

1. Today's sentences word for word wherever a tag maps, and one table of drafts for the rest that he reads once
   (recommended: one sitting, nothing changes unread).
2. Tags with no sentence read the general failure sentence at move 3; words follow later.
3. He writes them.

Blocks 7: catalog-03, 06, 16, 20, 23, web-21, tests-15.

**Q4. A keep and its rivals: the new sentences and the count.** Under decision 14 nothing is written on a rival, so
its reason ("left out: row 4 was kept"), the clash line naming two people, and what N counts in "Row kept, N copies
left out" are new text.

1. The rival's reason names the kept row, and N counts the rivals the rule now leaves out (recommended: the number
   still matches what the screen shows).
2. The toast loses its count.

Blocks 1: web-18 (and a case of tests-18).

**Q5. Matching a column: two changes of behaviour, and one refusal with nowhere to live.**

- A pick by hand of the column a heading already gave records nothing under the brief's rule; today it writes the
  choice and an Activity line. Recommended: nothing recorded, as the brief says. Or: keep the line, which puts
  "by hand" back into the columns' text.
- A column position the file does not have is refused today ("... has no column at that position."). `decide` cannot
  read inside the columns' text. Recommended: a position past the file reads as "none" wherever the text is read (no
  screen can send one; a crafted call writes nothing wrong, and the sentence is no longer reached). Or: the match
  goes through a server handler, as Confirm does, and keeps the sentence, losing the instant pick.

Blocks 5: catalog-02, 05, 07, web-24, tests-23.

**Q6. Whose name is on a line once events carry only a member's id?** `activity.actorName`,
`importBatch.confirmedByName` and "imported by" hold the name as it was at the act.

1. The projection reads the member's name when it writes and stores it in today's columns (recommended: no name in
   an event kept for ever, no table changes; it differs from today only after a rename exists, and on a rebuild).
2. The actor gains a name and every event carries it: today's rule exactly, and a person's name in the record for
   ever (against the direction of 39).
3. Drop the twelve name columns and join the member row at read (catalog-26): the name as it is now.

Blocks 6: access-05, catalog-09, 15, 17, 19, 26.

**Q7. What the Result step says while a confirm's items are still being written** (decision 17 left it "not
written"). The import's event holds the counts the handler stated; the items land one command at a time, and a row's
item can be created by another import in between.

1. "Writing your items" with no counts until the last item is written; then every number read from what is stored
   (recommended: the after-confirm standard says each number is read back from what is stored). The audit line
   "Created N items" is written then too.
2. The stated counts at once, with "Writing your items" beside them.
3. Counts that climb as items land.

The same choice for a take-back's removed, restored and kept.
Blocks 8: catalog-17, 18, 19, 20, 22, web-27, 28, tests-25.

**Q8. What does `bun run dev` run from move 3?** His answer of 2026-11-27 ("Calls only, for now") said it is decided
again when the first screen needs a live read; that is move 3, not move 7. Two facts: a live read does not work
through the site's route under Vite (`apps/inventory/src/server/Models.ts`, `inMemoryOn`), and the models there live
in memory, so a restart loses every import's events while local D1 keeps its rows (a staged import would read as not
staged).

1. `bun run dev` starts both Workers under `alchemy dev` from move 3 (recommended if its local Durable Object
   storage survives a restart; not checked). He rejected on 2026-11-26 a local database lost on every start.
2. Vite stays, and each start resets local D1 so rows and events start empty together.
3. Vite stays and the memory host is given a store of our own; that is code outside the library.

Blocks the on-screen check of 18 items (every L4 item) and host-14's seen-in-the-app half.

**Q9. Four names the brief does not have.** An item that disagrees with the brief is his.

- A second saga for the take-back's walk (`TakeBackItems`) with its policy; the brief says one saga keyed by the
  confirm, and one key is one run.
- A fourth projection for the confirm's and take-back's batches (`ImportBatches`), or `DraftRows` handles them.
- "What a take-back would do now" as its own query (`TakeBackPreview`), or as fields of `ImportResultCounts`.
- A model's address: `/api/model/<model>/member` (and usage's moved under it), since `/api/model/member` is usage's.

Recommended: all four as named, written into the brief (each keeps one block to one job; a `version` bump of
`DraftRows` then never runs a confirm's batch again).
Blocks 7: catalog-17, 19, 21, 22, host-14, host-23, web-09.

**Q10.** Not asked: section 4's stage is the brief's own list, not a question.

**Q11. What does Redo offer once the history comes from the server?** Today: the steps undone since the last new
decision, in this browser only.

1. The same rule, read from the server, so it survives a refresh and shows on another device (recommended).
2. Redo is not offered after a refresh.
3. A new decision no longer empties it.

With it: the history newest first, 50 steps a page. Blocks 3: web-23, catalog-13, web-20.

**Q12. Is accepting the same proposals in another order still a change?** Sorting `accepted` and `reverted` makes
it "no change" and leaves the row the first person's (it widens "Answer says 'no change'" and decision 3).
Recommended: leave the two lists unsorted at move 3; sort only `edits`, which needs no decision. Blocks half of 1:
web-16.

**Q13. How do the seeded organization's reference items arrive?** A row inserted into `item` has no instance behind
it, so a later create does not see it.

1. A seed step sends `CreateItem` through the server Api after the migrations (recommended; it is a seed written for
   the new model, as decision 37 says). Under Q8's option 2 it runs at every start.
2. No reference items at move 3.

Blocks 4: catalog-14, 15, host-16, tests-25.

**Q14. What a browser kept before move 3.** Waiting rows in the page's store (no step, no command id) and a
version 1 saved progress cannot be sent as acts, and their imports are not carried in.

1. Read as none, and the test "a person's unfinished review is never thrown away by a new build" is retired with
   the reason (recommended, with decision 37).
2. Kept and shown as notices that could not be saved.

Blocks 2: web-19, web-20.

**Q15. `EffectUI`.** The library now ships a client for `@effect/ui` (not installed). The screens are React on
atoms, and the kit's model atoms are hand-written. Recommended: not used, as Foldkit, listed under "Blocks with no
use here". Or: tried in the scratchpad before web-09 to 12 are built by hand. Blocks nothing; it changes the goal's
last acceptance line.

**Q16. A runner that reaches a preview.** Previews answer only named emails behind Cloudflare Access; tests-21 needs
a service token, or runs only under `ALCHEMY_DEV=1`. Recommended: local only at move 3. Blocks 1: tests-21.

**Q17. Sealing a group's rows (catalog-27).** Against his answer to 39. Recommended: not at move 3; closed, or left
with the items under "none". Blocks 1.

### Decided by the rule, not asked

Lines for "Decided by the rule, for him to overrule" (the file is not edited by this pass):

- A take-back pressed while the confirm's items are still being written; refused `ItemsStillBeingWritten`, kept by
  the screen and shown, never dropped; a fact on `Import` (`ItemsWritten`) and the refusal before it; catalog-23.
  Its sentence is Q3's.
- A group in force whose patch rests on a field a later match moved; those parts are out of force on each of its
  rows and named as taken back to everyone, the rest of the group stands; the reader and `DraftRows`; catalog-08. It
  changes the counts "taken back" shows, so he is told before it is built.
- A reopen pressed on an import someone already reopened; shown as already open (`NotClosed`), nothing dropped; the
  screen; catalog-24.
- A remove pressed on an import already removed; shown as removed (`NotOpen` with the import's status), not as an
  error; the screen; catalog-24.
- A reopen or a take-back pressed on a screen that has not received the import's last change; refused
  `ReviewMovedOn`, the import shown as it is now and the press as refused; `Imports.atoms.ts` and the Result step;
  web-25.
- A press that was taken, whose read does not arrive in time; shown as taken with the screen said to be behind,
  never as failed; the follow atoms; web-15.
- An act sent to a row or an import another act holds, which times out; held and shown, not dropped; the queue;
  host-14, catalog-06.
- A waiting act on a row a colleague's group may touch; neither sent again nor held until the screen has that
  group's rows, then held and shown with both; the fold and the queue; web-22.
- `DraftBusy` and `RevisionAhead` have no counterpart: an act is decided in its turn; each refusal is held and
  shown; the queue; tests-16.
- A second press of the same match under a new command id is refused `MatchedSince`; the queue knows its own match
  from the command's reply and does not show it as a colleague's; catalog-06, 07.

Already on his list and only built at move 3: `PutBackSince`, `UndoneSince`, `ReviewMovedOn` on a group's undo,
`MatchedSince` on a row's undo, the word after a group's undo, a fix accepted on a rival.

### Design points that are not his

Named so no brief mistakes them for questions: the order of a group act's two events for `DraftRows` and the screen
(the brief calls it move 3's work); where a part's matching is kept (catalog-08); `Item`'s version as a text and the
`item.revision` column (catalog-14, 15); the order of the D1 batch and `StageImport` at finish (catalog-05);
`ImportReview` as one answer or paged, by measurement (catalog-12); what the digest is made from (catalog-16,
web-26); the agent context's shape by what the prover reads (catalog-28); a new migration file, not a fold of the
eight (host-16; the brief says "add its tables beside").

## 4. What needs him, and what does not

**Needs a stage or a deploy that only he makes:**

- **tests-21**: the flow on a deployed stage (and Q16).
- **The brief's own line for move 3**: "a test stage he deploys with the move, before the Review step moves: the
  group act and one confirm are measured there". It gates the last step of web-17, web-19 and web-22 reaching main,
  not their building.
- **host-14**, the measuring half only; **web-14**, the time to the first drawn row against today's, and a slower
  screen is his to accept; **tests-19**, the times of Proof 7; **host-20**, a `version` bump seen on a stage;
  **host-16**, applying the migration to a stage.
- **The goal's acceptance**: the messy sample's 155 items seen on screen after the move.

**Buildable and checkable without him**, once his answers are in:

- In memory, Node tests only (stories, proofs, Verify, Api tests in process): all of L0 and L1, and the model
  halves of L2 (25 items and parts of more).
- With local D1 (slow tests): L2's adapters and handlers, host-16, host-20's test, tests-19, 22, 23, 24.
- Under `bun run dev:alchemy` (the harness): host-14, host-17, tests-20.
- On screen: L4, under whatever Q8 gives.

Nothing in the 72 needs a login, a plan or a state command from an agent.

## 5. Overlap with `goals/module-kinds-everywhere`

Existing files a step moves or renames that a move 3 item edits. A step with no line touches no file in common.

| Step | It moves or renames | Move 3 items that edit the same files | Order |
| --- | --- | --- | --- |
| 3 census | reads only | none; each new file of move 3 changes its counts | either |
| 5 layers for every package | `Kinds.schema.ts`, `BlockFiles.rules.ts` | none edit them. web-21 needs a home the web layer holds; a second `apps/model` host file gets a row here | step 5 first helps |
| 6 kernel, drivers | `packages/kernel/src/*` | access-05 and catalog-28 read `Agent.context.ts`, `AgentRun.schema.ts`, `Actor.context.ts` through export keys; no edit expected | either |
| 7 client, review | every file of `packages/client/src` and `packages/review/src` | web-10, 11 (`Model.atoms.ts`, `Optimistic.atoms.ts`), web-14 (`Early.runtime.ts`), catalog-03 (`SayError.controller.ts`), web-13, tests-26 (`Member.atoms.ts`); web-17, 18, 23 (`ReviewDraft.rules.ts`, `ReviewRegion.atoms.ts`, `ReviewRegion.types.ts`), web-20 (`SavedProgress.schema.ts`, `SavedProgress.hook.ts`) | step 7 before L4, or after it; never beside. web-17's region half is L0, so step 7 first |
| 8 infra, ontology, CLI | `packages/infra/src/*` | host-14 and host-17 only if the stack changes (not expected); host-20 reads `StagePlan.rules.ts` | either |
| 9 the two apps | `apps/inventory/src`, `apps/model/src` (its own rule: "no uptake branch open on the app") | host-14 (`apps/model/src/Models.ts`, `ModelRoutes.ts`, a file beside `UsageHost.ts`; `apps/inventory/src/server/Models.ts`, `ModelRoute.ts`), host-18, host-19 (`App.ts`, `handlers.ts`, `api/v1/Api.ts`), host-21, web-09 (`src/web/lib/models.ts`), web-14, catalog-05, 16, 20, 24, 25 | step 9 before L2 opens on the app, or after L5. This is the widest clash |
| 11 the models' `.rules.ts` | 17 files of the catalog's model | catalog-02 (`Review/Mapping.rules.ts`), catalog-08 (`Import/Rematch.rules.ts`), catalog-30 (deletes `Import/Waited.rules.ts`), catalog-16 and web-26 (`Confirm/Confirm.rules.ts`), web-18 (`Review/Review.rules.ts`), catalog-05 (`Staging/*.rules.ts`), web-22 (a new `Review/ReviewFold.rules.ts`) | step 4's rule first, so a new file is named once; the three rewritten files move after their items |
| 12 the other `.rules.ts` | `packages/review/src/ReviewDraft.rules.ts` among 50 | web-17, 18, 23 | with step 7 |
| 13 `.value.ts` as a kind | `Kinds.schema.ts`, `packages/*/model/turbo.json` | every item that adds a model file reads `turbo.json`'s inputs; catalog-02, 14 want the kind | step 13 before catalog-02 and 14 saves a second move |
| 14 the models' values | `Review/Change.schema.ts` first, `Row/Level.schema.ts`, values inside `.rules.ts` files | catalog-02, 06, 07, 16, 27 (`Change.schema.ts`), catalog-13 (`Level.schema.ts`) | step 14 before catalog-02, or catalog-02 writes its codecs where step 14 will put them |
| 15 docs | `docs/architecture.md`, `laws.md`, `kit.md` | move 3 rewrites `CLAUDE.md`, `docs/standards/undo.md`, `saved-progress.md`, `docs/building.md` | different files; either |
| 16 a kind's folder whatever the count | `Review/`'s four commands to `Review/commands/`, `Row/` and `Group/` events to `events/` | catalog-06 (the four commands gain a `reply`), access-05 and catalog-28 (commands), catalog-09 and 27 (`Group/*.event.ts`), every mutant that names those files; catalog-14's new `Item` module is flat before the step and foldered after | step 16 before catalog-06's model half and catalog-14 |
| 18 pattern export keys | all 58 keys of `packages/catalog/model/package.json`, the contract's, and every import of them in the repository | every item that adds a key or imports the model from another package: catalog-04, 09 to 15, host-14, 15, 18, every web item, every app test | step 18 rewrites imports repository-wide: it lands between layers, with no move 3 branch open |
| 19 the contracts' values | `Import/Decision.payload.ts`, `Import.read.ts`, `Mapping.read.ts`, `Catalog.contract.ts` | catalog-06, 07, 11, 12, 16, 20, web-16, host-19 | after L5, when most of those shapes have left |
| 20 `block-files` reads a model's tests | `BlockFiles.rules.ts` | none edit it; every new story must already read blocks as namespaces | either |
| 4, 10, 17, 21 | his batch; foundation and `ui`; an experiment; upstream notes | none | either |

The cheapest order by this table: module-kinds 13, 14 (for `Change.schema.ts`) and 16 before move 3's L0 model
items; 7 and 12 before web-17; 9 before L2 touches the apps; 18 at a layer boundary; 19 after L5.

## Not read, not checked

- No test, proof, Verify or slow suite was run. No path count was measured.
- The inventory's 72 items were read in a shortened form: "Where" in full for the existence check only (every path
  exists; lines were compared with file lengths, not opened one by one), "Becomes", "Blocked by" and "Fails without
  it" cut at 550 to 1,500 characters (the tails of 14 were read separately), "Checked" and "For the person" not
  read.
- Of the brief: "Order of moves", "Map", "What each move needs from Benjamin", "The contract and the ports", "Where
  each read and refusal is answered from", "What each table becomes" and "Decisions that can wait". The sketch
  (lines 193 to 770), the rabbit holes, the no-gos and the Proof section were not read here.
- Of the exploration's DECISIONS: "Open", the standing rule and its list, and every move 2 entry. The entries of
  2026-11-19 to 2026-11-25 were not re-read.
- `goals/module-kinds-everywhere/SPEC.md` was not read; only its PLAN.
- Research 08, `docs/verify.md`, `docs/building.md` and `docs/patches.md` were not opened.
- Library facts were checked by search only for: the pin, the file list, `Projection` (`batch`, `version`,
  `writes`, `caughtUp`), `Query` (`waitsFor`, `paged`, `take`), `MissingWorkflowEngine`, the heads of `FanOut.ts`
  and `EffectUI.ts`. Every other library claim above is the inventory's, at `e1c3e6d`, and is read again per brief.
- Whether `alchemy dev` keeps local Durable Object storage across a restart (Q8) was not checked.
- Whether production holds a deploy with people's browsers on it (Q14) was not checked.
