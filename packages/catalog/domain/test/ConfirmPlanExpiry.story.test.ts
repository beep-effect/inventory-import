/**
 * Expiry and acceptance go through the same import on the memory host.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import { assertFailure, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"
import { Story } from "@alchemy.run/domain/Story"

import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { sweepConfirmPlan } from "@inventory/catalog-domain/Confirm/ConfirmPlanExpiry.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { ConfirmPlanExpiryPage } from "@inventory/catalog-domain/Confirm/values/ExpiringConfirmPlan.value"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { ImportNotFound, NoImportThere } from "@inventory/catalog-domain/Import/Import.rejection"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import * as AuthorizeConfirmPlanExpiry from "@inventory/catalog-domain/Import/commands/AuthorizeConfirmPlanExpiry.command"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import { ConfirmPlanExpired } from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as MarkItemsTakenBack from "@inventory/catalog-domain/Import/commands/MarkItemsTakenBack.command"
import * as MarkItemsWritten from "@inventory/catalog-domain/Import/commands/MarkItemsWritten.command"
import * as RemoveImport from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
import * as ReopenImport from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ConfirmPlanFenced from "@inventory/catalog-domain/Import/events/ConfirmPlanFenced.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { ConfirmPlanHistory } from "@inventory/catalog-domain/Import/values/ConfirmPlanHistory.value"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

class ExpiryModel extends Domain.Model("ExpiryModel", { aggregates: [Import] }) {}

const importId = ImportId.make("00000000-0000-4000-8000-000000000025")
const expired = ConfirmId.make("00000000-0000-4000-8000-000000000026")
const used = ConfirmId.make("00000000-0000-4000-8000-000000000027")
const organizationId = "org_prairie"
const actor = Actor.make({ organizationId, memberId: "ana", name: "Ana", role: "editor", agent: O.none() })

it.effect(
  "refuses expiry when the import has either unknown-history sentinel",
  Effect.fnUntraced(function* (): Effect.fn.Return<void> {
    const staged = ImportStaged.evolve(
      ImportState.Unstaged.make({}),
      ImportStaged.Event.make({ organizationId, fileName: "items.csv", rows: 1, columns: "by heading", by: "ana" })
    )
    assertTrue(ImportState.guards.Open(staged))
    for (const accepted of ["unrecorded", "Unrecorded"]) {
      const state = ImportState.Open.make(
        Struct.assign(staged, { planHistory: ConfirmPlanHistory.make({ accepted, fenced: "" }) })
      )
      const result = yield* AuthorizeConfirmPlanExpiry.decide(
        state,
        AuthorizeConfirmPlanExpiry.Command.make({
          importId,
          plan: expired
        })
      ).pipe(Effect.provideService(CurrentActor, actor), Effect.result)
      assertFailure(result, ImportNotFound.make({ reason: NoImportThere }))
    }
  })
)

it.effect(
  "an unused plan is fenced before deletion and an accepted plan stays protected",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
    const model = yield* ExpiryModel.layer(Layer.empty).pipe(
      Layer.provide(InMemory.make().layer),
      Layer.merge(ConfirmPlanStoreMemory),
      Layer.build,
      Effect.orDie
    )
    const imports = Context.get(model, Import)
    const plans = Context.get(model, ConfirmPlanStore)
    yield* imports
      .import(
        Import.ref(importId),
        [ImportStaged.Event.make({ organizationId, fileName: "items.csv", rows: 1, columns: "by heading", by: "ana" })],
        { commandId: "stage" }
      )
      .pipe(Effect.orDie)

    const authorize = (plan: ConfirmId) =>
      imports
        .send(AuthorizeConfirmPlanExpiry.Command.make({ importId, plan }), { commandId: `authorize-expiry/${plan}` })
        .pipe(Effect.provideService(CurrentActor, actor), Effect.orDie)
    const confirm = (planId: ConfirmId) =>
      imports
        .send(
          ConfirmImport.Command.make({
            importId,
            planId,
            seen: 0,
            planAt: 0,
            shown: "shown",
            plan: "shown",
            created: 1,
            updated: 0,
            already: 0,
            notImported: 0
          }),
          { commandId: planId }
        )
        .pipe(Effect.provideService(CurrentActor, actor))

    const fenced = yield* authorize(expired)
    const replay = yield* authorize(expired)
    expect(fenced.reply.outcome).toEqual(AuthorizeConfirmPlanExpiry.Outcome.cases.FencedUnused.make({}))
    expect(replay.reply.outcome).toEqual(fenced.reply.outcome)
    expect(replay.version).toBe(fenced.version)
    const refused = yield* confirm(expired).pipe(Effect.flip, Effect.orDie)
    expect(refused).toEqual(ConfirmPlanExpired.make({}))
    const usedPlan = StagedConfirmPlan.make({
      commandId: used,
      seen: 0,
      planAt: 0,
      shown: "shown",
      digest: "shown",
      plan: ConfirmPlan.make({ draft: importId, rows: [] }),
      replacements: []
    })
    yield* plans.stage({ organizationId, plan: usedPlan })
    yield* confirm(used).pipe(Effect.orDie)
    const kept = yield* authorize(used)
    expect(kept.reply.outcome).toEqual(AuthorizeConfirmPlanExpiry.Outcome.cases.KeepAccepted.make({}))
    yield* imports
      .send(MarkItemsWritten.Command.make({ importId, plan: used, created: 1, updated: 0, skipped: [] }))
      .pipe(Effect.provideService(CurrentActor, actor), Effect.orDie)
    yield* imports
      .send(TakeBackImport.Command.make({ importId, seen: 1, kept: 0, keptReplaced: 0 }))
      .pipe(Effect.provideService(CurrentActor, actor), Effect.orDie)
    // A reopen waits for the take-back's walk to be recorded.
    yield* imports
      .send(
        MarkItemsTakenBack.Command.make({
          importId,
          takeBack: 2,
          removed: 1,
          restored: 0,
          kept: 0,
          keptReplaced: 0,
          keptRows: []
        })
      )
      .pipe(Effect.provideService(CurrentActor, actor), Effect.orDie)
    yield* imports
      .send(ReopenImport.Command.make({ importId, seen: 2 }))
      .pipe(Effect.provideService(CurrentActor, actor), Effect.orDie)
    yield* imports
      .send(RemoveImport.Command.make({ importId, seen: 3 }))
      .pipe(Effect.provideService(CurrentActor, actor), Effect.orDie)
    const afterRemoval = yield* imports
      .send(AuthorizeConfirmPlanExpiry.Command.make({ importId, plan: used }), {
        commandId: "verify-expiry-after-removal"
      })
      .pipe(Effect.provideService(CurrentActor, actor), Effect.orDie)
    expect(afterRemoval.reply.outcome).toEqual(kept.reply.outcome)
    const now = yield* DateTime.now
    const page = ConfirmPlanExpiryPage.make({
      before: DateTime.add(now, { milliseconds: 1 }),
      after: O.none(),
      take: 1
    })
    const candidates = yield* plans.expired(page)
    const candidate = yield* Effect.fromOption(A.head(candidates)).pipe(Effect.orDie)
    const retained = yield* sweepConfirmPlan(candidate).pipe(Effect.provideContext(model), Effect.orDie)
    expect(retained).toEqual(kept.reply.outcome)
    const remaining = yield* plans.expired(page)
    const saved = yield* plans.get({ organizationId, commandId: used })
    expect(remaining).toEqual([])
    expect(saved).toEqual(O.some(usedPlan))
  }, Effect.scoped)
)

it.effect("the same import refuses a confirm whose plan was fenced", () =>
  Story.make(ExpiryModel)(
    Story.provide(CurrentActor, actor),
    Story.given(
      Import.ref(importId),
      ImportStaged.Event.make({ organizationId, fileName: "items.csv", rows: 1, columns: "by heading", by: "ana" })
    ),
    Story.when(AuthorizeConfirmPlanExpiry.Command.make({ importId, plan: expired })),
    Story.then(Import.ref(importId), ConfirmPlanFenced.Event.make({ plan: expired })),
    Story.when(
      ConfirmImport.Command.make({
        importId,
        planId: expired,
        seen: 0,
        planAt: 0,
        shown: "shown",
        plan: "shown",
        created: 1,
        updated: 0,
        already: 0,
        notImported: 0
      })
    ),
    Story.rejected(ConfirmPlanExpired.make({})),
    Story.then(Import.ref(importId))
  )
)

it.effect(
  "sweeping preserves an ambiguous candidate and deletes it only after the import can authorize expiry",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
    const model = yield* ExpiryModel.layer(Layer.empty).pipe(
      Layer.provide(InMemory.make().layer),
      Layer.merge(ConfirmPlanStoreMemory),
      Layer.build,
      Effect.orDie
    )
    const imports = Context.get(model, Import)
    const plans = Context.get(model, ConfirmPlanStore)
    const plan = StagedConfirmPlan.make({
      commandId: expired,
      seen: 0,
      planAt: 0,
      shown: "shown",
      digest: "shown",
      plan: ConfirmPlan.make({ draft: importId, rows: [] }),
      replacements: []
    })
    yield* plans.stage({ organizationId, plan })
    const now = yield* DateTime.now
    const page = yield* plans.expired(
      ConfirmPlanExpiryPage.make({ before: DateTime.add(now, { milliseconds: 1 }), after: O.none(), take: 10 })
    )
    const candidate = yield* A.head(page).pipe(Effect.fromOption, Effect.orDie)
    const sweep = sweepConfirmPlan(candidate).pipe(Effect.provideContext(model))
    const ambiguous = yield* Effect.result(sweep)
    assertFailure(ambiguous, ImportNotFound.make({ reason: NoImportThere }))
    const retained = yield* plans.get({ organizationId, commandId: expired })
    expect(retained).toEqual(O.some(plan))

    yield* imports
      .import(
        Import.ref(importId),
        [ImportStaged.Event.make({ organizationId, fileName: "items.csv", rows: 1, columns: "by heading", by: "ana" })],
        { commandId: "stage" }
      )
      .pipe(Effect.orDie)
    const swept = yield* sweep.pipe(Effect.orDie)
    expect(swept).toEqual(AuthorizeConfirmPlanExpiry.Outcome.cases.FencedUnused.make({}))
    const missing = yield* plans.get({ organizationId, commandId: expired })
    expect(missing).toEqual(O.none())
  }, Effect.scoped)
)
