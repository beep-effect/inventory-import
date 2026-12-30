/**
 * A take-back's walk of the items on the memory host, on an isolated model of its own (the import and its items, the
 * projections `ItemRows` and `ImportBatches`, the sagas `CreateItems` and `TakeBackItems` and the policies that start
 * them), unregistered in `Catalog` until the cutover, as `CreateItems` is tested. A confirm writes one item and
 * replaces one; the take-back is pressed and its policy starts the walk; the walk removes, puts back and keeps, records
 * what it did with `MarkItemsTakenBack`, and `ImportBatches` writes the take-back's counts, names each kept row and
 * stamps the line when the walk was recorded. Said plainly: tests of what each valid act does, not a proof; the
 * saga, the policy and the projection have no rule the prover reads.
 *
 * The one thing not to break: an item someone changed since the import wrote it is counted kept and named by its
 * row, never counted removed or put back.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"
import type { StoryFailure } from "@alchemy.run/domain/Story"
import { Story } from "@alchemy.run/domain/Story"

import { withStatics } from "@beep/schema/SchemaUtils"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { OutcomeReason } from "@inventory/catalog-contract/Import/values/RowOutcome.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { StagedReplacement } from "@inventory/catalog-domain/Confirm/values/StagedReplacement.value"
import type { ImportBatchesState } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
import { ImportBatchesMemory, importBatchesMemory } from "@inventory/catalog-domain/Draft/ImportBatchStore.memory"
import type { BatchOutcome } from "@inventory/catalog-domain/Draft/values/BatchOutcome.value"
import { TakeBackCounts } from "@inventory/catalog-domain/Draft/values/ImportBatch.value"
import { CatalogueHistory } from "@inventory/catalog-domain/Import/CatalogueHistory.external"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as ReopenImport from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportReopened from "@inventory/catalog-domain/Import/events/ImportReopened.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsTakenBack from "@inventory/catalog-domain/Import/events/ItemsTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import {
  CatalogueAction,
  CatalogueEntry,
  CatalogueKey,
  CatalogueResult
} from "@inventory/catalog-domain/Import/values/CatalogueEntry.value"
import { TakeBackWalk } from "@inventory/catalog-domain/Import/values/TakeBackWalk.value"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { ItemRowsMemory, itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import * as ReplaceItem from "@inventory/catalog-domain/Item/commands/ReplaceItem.command"
import * as ItemCreated from "@inventory/catalog-domain/Item/events/ItemCreated.event"
import * as ItemRemoved from "@inventory/catalog-domain/Item/events/ItemRemoved.event"
import * as ItemReplaced from "@inventory/catalog-domain/Item/events/ItemReplaced.event"
import * as ItemRestored from "@inventory/catalog-domain/Item/events/ItemRestored.event"
import type { ItemRow } from "@inventory/catalog-domain/Item/values/ItemRow.value"
import type { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import type { ItemRowsState } from "@inventory/catalog-domain/Item/values/ItemRowsState.value"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { ImportBatches, ImportBatchesLive } from "../src/Draft/ImportBatches.projection.ts"
import { CreateItems, CreateItemsLive } from "../src/Item/CreateItems.saga.ts"
import { ItemRows, ItemRowsLive } from "../src/Item/ItemRows.projection.ts"
import { TakeBackItems, TakeBackItemsLive } from "../src/Item/TakeBackItems.saga.ts"
import { TakeBackItemsOnTakenBack, TakeBackItemsOnTakenBackLive } from "../src/Item/TakeBackItemsOnTakenBack.policy.ts"
import { WriteOnConfirm, WriteOnConfirmLive } from "../src/Item/WriteOnConfirm.policy.ts"
import { confirmStock, confirmTable, reviewForConfirm, unstocked } from "./confirmFixture.ts"
import type { SagaTrouble } from "./sagaTrouble.ts"
import { sagaTrouble } from "./sagaTrouble.ts"
import { EveryoneStillIn } from "./session.ts"
import { heldItemRows, nudgeOf, stagedTableOf } from "./support.ts"

/** The model a take-back's walk is tested on until it is registered in `Catalog`. */
class TakeBackModel extends Domain.Model("TakeBackModel", {
  aggregates: [Import, Item],
  projections: [ItemRows, ImportBatches],
  sagas: [CreateItems, TakeBackItems],
  policies: [WriteOnConfirm, TakeBackItemsOnTakenBack]
}) {}

const organizationId = "org_prairie"
const by = "ana"
const owner = Actor.make({ organizationId, memberId: by, name: "Ana", role: "editor", agent: O.none() })
const editor = Actor.make(Struct.assign(owner, { memberId: "dana" }))
const importId = ImportId.make("00000000-0000-4000-8000-000000000221")
const seedImport = ImportId.make("00000000-0000-4000-8000-000000000222")
const confirmId = ConfirmId.make("00000000-0000-4000-8000-000000000223")
// Row 2 is created, row 3 replaces the stored bolt, row 4 is already there, row 5 is not imported.
const plan = confirmPlan({
  draft: importId,
  review: reviewForConfirm({ storedItems: confirmStock, out: false }),
  authors: {}
})
const itemText = S.fromJsonString(ItemFields).pipe(
  withStatics((schema) => ({
    encodeEffect: S.encodeEffect(schema)
  }))
)
const walkKey = `takeback:${importId}:2`

/** What a run leaves to look at, read once the walk has run. */
type Walked = {
  readonly history: ReadonlyArray<CatalogueEntry>
  /** The walk's status, as the saga answers it. */
  readonly status: unknown
  /** The walk's status after the same take-back is started again. */
  readonly restatus: unknown
  /** How many commits starting it again added. */
  readonly restartCommits: number
  readonly life: ImportState.State
  readonly rows: ItemRowsState["rows"]
  readonly batches: ImportBatchesState
  readonly pressedAt: DateTime.Utc
  readonly created: string
  readonly replaced: string
}

/**
 * Confirms the plan (the bolt stored first, as the replace expects), lets the items be written, edits the item named
 * by `edit` if any, presses Take back with that one counted kept, a minute later lets the walk run, and answers what
 * is there to look at.
 */
const walkedAfter = Effect.fnUntraced(function* (
  edit: "Created" | "Replaced" | "None"
): Effect.fn.Return<Walked, StorageUnavailable, Scope.Scope> {
  const memory = yield* Effect.clockWith((clock) =>
    Effect.succeed(InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() }))
  )
  const history = yield* Ref.make<ReadonlyArray<CatalogueEntry>>([])
  const recorder = CatalogueHistory.toLayer(
    Effect.succeed(
      CatalogueHistory.of({
        write: Effect.fn("CatalogueHistory.write")(({ entry }) =>
          Ref.update(history, A.append(entry)).pipe(
            Effect.as(O.some({ commit: "1234567890123456789012345678901234567890" }))
          )
        )
      })
    )
  )
  const model = yield* Layer.build(
    TakeBackModel.layer(
      Layer.mergeAll(
        CreateItemsLive,
        TakeBackItemsLive,
        ItemRowsLive,
        ImportBatchesLive,
        WriteOnConfirmLive,
        TakeBackItemsOnTakenBackLive
      )
    ).pipe(
      Layer.provide(recorder),
      Layer.provide(memory.layer),
      Layer.provide(EveryoneStillIn),
      Layer.provideMerge(importBatchesMemory),
      Layer.provideMerge(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
      Layer.provideMerge(ConfirmPlanStoreMemory)
    )
  ).pipe(Effect.orDie)
  const imports = Context.get(model, Import)
  const items = Context.get(model, Item)
  const tick = memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))
  const update = yield* A.findFirst(plan.rows, PlannedRow.guards.Update).pipe(Effect.fromOption, Effect.orDie)
  const ready = yield* A.findFirst(plan.rows, PlannedRow.guards.Ready).pipe(Effect.fromOption, Effect.orDie)
  const bolt = yield* A.findFirst(confirmStock, (item) => item.sku === update.sku).pipe(Effect.fromOption, Effect.orDie)
  const original = yield* itemText.encodeEffect(fieldsOf(bolt)).pipe(Effect.orDie)
  yield* items
    .send(
      CreateItem.Command.make({
        organizationId,
        sku: bolt.sku,
        fields: original,
        version: "reviewed",
        importId: seedImport,
        confirm: "seed",
        row: 1,
        part: 0
      })
    )
    .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
  yield* Context.get(model, ConfirmPlanStore).stage({
    organizationId,
    plan: StagedConfirmPlan.make({
      commandId: confirmId,
      seen: 0,
      planAt: 0,
      shown: "reviewed",
      digest: "reviewed",
      plan,
      replacements: [
        StagedReplacement.make({
          row: RowId.make(`row-${update.rowNumber}`),
          itemId: bolt.id,
          revision: bolt.revision,
          version: O.some("reviewed")
        })
      ]
    })
  })
  yield* imports
    .import(
      Import.ref(importId),
      [
        ImportStaged.Event.make({
          organizationId,
          fileName: confirmTable.fileName,
          rows: plan.rows.length,
          columns: "by heading",
          by
        })
      ],
      { commandId: "stage-test" }
    )
    .pipe(Effect.orDie)
  yield* imports
    .send(
      ConfirmImport.Command.make({
        importId,
        planId: confirmId,
        seen: 0,
        planAt: 0,
        shown: "reviewed",
        plan: "reviewed",
        created: 1,
        updated: 1,
        already: 1,
        notImported: 1
      }),
      { commandId: confirmId }
    )
    .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
  yield* Effect.repeat(tick, { times: 5 })
  const created = ready.sku
  const replaced = update.sku
  // Dana edits one of the items the import wrote: it is on a version the import did not make.
  if (edit !== "None") {
    const sku = edit === "Created" ? created : replaced
    const stored = yield* items.get(Item.ref(`${organizationId}/${sku}`))
    const version = stored.status === "Stored" ? stored.version : ""
    const fields = yield* itemText
      .encodeEffect(
        ItemFields.make(Struct.assign(edit === "Created" ? ready.item : fieldsOf(bolt), { name: "Edited by Dana" }))
      )
      .pipe(Effect.orDie)
    yield* items
      .send(
        ReplaceItem.Command.make({
          organizationId,
          sku,
          expect: version,
          fields,
          version: "edited",
          importId: seedImport,
          confirm: "edit"
        })
      )
      .pipe(Effect.provideService(CurrentActor, editor), Effect.orDie)
  }
  const pressedAt = yield* DateTime.now
  yield* imports
    .send(
      TakeBackImport.Command.make({
        importId,
        seen: 1,
        kept: edit === "Created" ? 1 : 0,
        keptReplaced: edit === "Replaced" ? 1 : 0
      })
    )
    .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
  // The walk takes a minute: what it records carries that time, never the press's.
  yield* TestClock.adjust("1 minute")
  yield* Effect.repeat(tick, { times: 8 })
  const walker = Context.get(model, TakeBackItems)
  const status = yield* walker.get(walkKey).status
  const life = yield* imports.get(Import.ref(importId))
  const { rows } = yield* Ref.get(Context.get(model, ItemRowsMemory).ref)
  const batches = yield* Ref.get(Context.get(model, ImportBatchesMemory).ref)
  // The same take-back started again is the same run.
  const commits = memory.control.commits.length
  yield* walker.start(walkKey, { importId, organizationId, change: 2, since: 0, by })
  yield* Effect.repeat(memory.control.drain, { times: 3 })
  const restatus = yield* walker.get(walkKey).status
  const restartCommits = memory.control.commits.length - commits
  return {
    history: yield* Ref.get(history),
    status,
    restatus,
    restartCommits,
    life,
    rows,
    batches,
    pressedAt,
    created,
    replaced
  }
})

type WalkRun = ReturnType<Context.Service.Shape<typeof TakeBackItems>["get"]>
const WalkStatus = Data.taggedEnum<Effect.Success<WalkRun["status"]>>()

class HistoryAfterCutover extends Domain.Model("HistoryAfterCutover", {
  aggregates: [Import, Item],
  projections: [ItemRows],
  sagas: [TakeBackItems],
  policies: [TakeBackItemsOnTakenBack]
}) {}

it.effect(
  "records a new take-back of an older import and skips a completed walk on replay",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const story = Story.make(HistoryAfterCutover, {
      layer: Layer.mergeAll(TakeBackItemsLive, ItemRowsLive, TakeBackItemsOnTakenBackLive).pipe(
        Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
        Layer.provide(ConfirmPlanStoreMemory)
      ),
      stub: [CatalogueHistory]
    })
    const life = Import.ref(importId)
    const totals = { removed: 0, restored: 0, kept: 0, keptReplaced: 0 }
    const entry = CatalogueEntry.make({
      key: CatalogueKey.make({ organizationId: OrganizationId.make(organizationId), importId, change: 2 }),
      actions: [],
      result: CatalogueResult.cases.ImportTakenBack.make(totals)
    })
    const previous = [
      ImportStaged.Event.make({ organizationId, by, rows: 1, fileName: "earlier.csv", columns: "by heading" }),
      ImportConfirmed.Event.make({
        change: 1,
        plan: confirmId,
        by,
        created: 0,
        updated: 0,
        already: 1,
        notImported: 0
      }),
      ItemsWritten.Event.make({ plan: confirmId, created: 0, updated: 0, skipped: [] })
    ] as const
    const pressed = ImportTakenBack.Event.make({ ...totals, by, change: 2, since: 0 })
    const walked = ItemsTakenBack.Event.make({ ...totals, by, takeBack: 2, keptRows: [] })
    const completed = WalkStatus.Completed({ result: TakeBackWalk.make({ ...totals, keptRows: [] }) })
    const input = { importId, organizationId, change: 2, since: 0, by }
    yield* story(
      Story.given(life, ...previous, pressed, walked),
      Story.start(TakeBackItems, walkKey, input),
      Story.then(life),
      Story.saga(TakeBackItems, walkKey, completed)
    )
    yield* story(
      Story.given(life, ...previous),
      Story.provide(CurrentActor, owner),
      Story.when(TakeBackImport.Command.make({ importId, seen: 1, kept: 0, keptReplaced: 0 })),
      Story.then(life, pressed, walked),
      Story.call(CatalogueHistory.write, { entry }),
      Story.succeed(CatalogueHistory.write, O.some({ commit: "1234567890123456789012345678901234567890" })),
      Story.saga(TakeBackItems, walkKey, completed),
      // A fresh execution sees the old command receipt, including its original completion event.
      Story.start(TakeBackItems, "replay", input),
      Story.then(life),
      Story.saga(TakeBackItems, "replay", completed)
    )
  })
)

/** The import's second confirm, after it was opened again. */
const secondConfirm = ConfirmId.make("00000000-0000-4000-8000-000000000224")

/** The story of an import whose confirms staged these plans, each after the change its screen had seen. */
const storyOver = (
  confirms: ReadonlyArray<{ readonly commandId: ConfirmId; readonly seen: number; readonly plan: ConfirmPlan }>
) => {
  const plans = ConfirmPlanStoreMemory.pipe(
    Layer.tap((context) =>
      Effect.forEach(
        confirms,
        (of) =>
          Context.get(context, ConfirmPlanStore).stage({
            organizationId,
            plan: StagedConfirmPlan.make({
              ...of,
              planAt: 0,
              shown: "reviewed",
              digest: "reviewed",
              replacements: []
            })
          }),
        { concurrency: 1, discard: true }
      ).pipe(Effect.orDie)
    )
  )
  return Story.make(HistoryAfterCutover, {
    layer: Layer.mergeAll(TakeBackItemsLive, ItemRowsLive, TakeBackItemsOnTakenBackLive).pipe(
      Layer.provide(Layer.provideMerge(HeldItemsMemory, itemRowsMemory)),
      Layer.provide(plans)
    )
  })
}

/**
 * An import taken back a second time. Its first confirm created the crate and the bolt, and another import replaced the
 * bolt, so the first take-back removed the crate and kept the bolt. The other import was then taken back, which put the
 * bolt on its create's version again. The import was opened and confirmed again: the crate was created again, and the
 * bolt was already there, or was replaced when `replaces`. The second take-back is of that second confirm alone, so the
 * bolt stays stored on its create's version.
 */
const secondTakeBack = Effect.fnUntraced(function* (input: {
  readonly replaces: boolean
}): Effect.fn.Return<void, StoryFailure> {
  const crate = yield* A.findFirst(plan.rows, PlannedRow.guards.Ready).pipe(Effect.fromOption, Effect.orDie)
  const bolt = yield* A.findFirst(plan.rows, PlannedRow.guards.Update).pipe(Effect.fromOption, Effect.orDie)
  const older = yield* A.findFirst(confirmStock, (item) => item.sku === bolt.sku).pipe(Effect.fromOption, Effect.orDie)
  const crateText = yield* itemText.encodeEffect(crate.item).pipe(Effect.orDie)
  const boltText = yield* itemText.encodeEffect(bolt.item).pipe(Effect.orDie)
  const olderText = yield* itemText.encodeEffect(fieldsOf(older)).pipe(Effect.orDie)
  const boltVersion = `${confirmId}/${bolt.rowNumber}/0`
  const firstPlan = confirmPlan({ draft: importId, review: unstocked, authors: {} })
  const secondRows = A.filter(
    plan.rows,
    (row) => PlannedRow.guards.Ready(row) || (input.replaces && PlannedRow.guards.Update(row))
  )
  const story = storyOver([
    { commandId: confirmId, seen: 0, plan: firstPlan },
    { commandId: secondConfirm, seen: 3, plan: ConfirmPlan.make({ draft: importId, rows: secondRows }) }
  ])
  const life = Import.ref(importId)
  const crateLife = Item.ref(`${organizationId}/${crate.sku}`)
  const boltLife = Item.ref(`${organizationId}/${bolt.sku}`)
  const createdBy = (of: { readonly confirm: ConfirmId; readonly row: number; readonly fields: string }) =>
    ItemCreated.Event.make(
      Struct.assign(of, { organizationId, createdBy: by, importId, part: 0, version: `${of.confirm}/${of.row}/0` })
    )
  const replacedBy = (of: { readonly importId: ImportId; readonly confirm: string; readonly version: string }) =>
    ItemReplaced.Event.make(Struct.assign(of, { fields: olderText, was: boltText, wasVersion: boltVersion, by }))
  const restoredOf = (importOf: ImportId) =>
    ItemRestored.Event.make({ importId: importOf, fields: boltText, version: boltVersion })
  const updated = input.replaces ? 1 : 0
  const walk = { removed: 1, restored: updated, kept: 0, keptReplaced: 0 }
  yield* story(
    Story.given(
      crateLife,
      createdBy({ confirm: confirmId, row: crate.rowNumber, fields: crateText }),
      ItemRemoved.Event.make({ importId }),
      createdBy({ confirm: secondConfirm, row: crate.rowNumber, fields: crateText })
    ),
    Story.given(
      boltLife,
      createdBy({ confirm: confirmId, row: bolt.rowNumber, fields: boltText }),
      replacedBy({ importId: seedImport, confirm: "other", version: "other" }),
      restoredOf(seedImport),
      ...(input.replaces
        ? [replacedBy({ importId, confirm: secondConfirm, version: `${secondConfirm}/${bolt.rowNumber}/0` })]
        : [])
    ),
    Story.given(
      life,
      ImportStaged.Event.make({ organizationId, by, rows: 2, fileName: "twice.csv", columns: "by heading" }),
      ImportConfirmed.Event.make({
        change: 1,
        plan: confirmId,
        by,
        created: 2,
        updated: 0,
        already: 0,
        notImported: 0
      }),
      ItemsWritten.Event.make({ plan: confirmId, created: 2, updated: 0, skipped: [] }),
      ImportTakenBack.Event.make({ by, change: 2, since: 0, removed: 1, restored: 0, kept: 1, keptReplaced: 0 }),
      ItemsTakenBack.Event.make({
        by,
        takeBack: 2,
        removed: 1,
        restored: 0,
        kept: 1,
        keptReplaced: 0,
        keptRows: [{ row: RowId.make(`row-${bolt.rowNumber}`), why: "CreatedChangedSince" }]
      }),
      ImportReopened.Event.make({ change: 3, by }),
      ImportConfirmed.Event.make({
        change: 4,
        plan: secondConfirm,
        by,
        created: 1,
        updated,
        already: 1 - updated,
        notImported: 0
      }),
      ItemsWritten.Event.make({ plan: secondConfirm, created: 1, updated, skipped: [] })
    ),
    Story.provide(CurrentActor, owner),
    Story.when(TakeBackImport.Command.make({ importId, seen: 4, kept: 0, keptReplaced: 0 })),
    Story.then(
      life,
      ImportTakenBack.Event.make(Struct.assign(walk, { by, change: 5, since: 2 })),
      ItemsTakenBack.Event.make(Struct.assign(walk, { by, takeBack: 5, keptRows: [] }))
    ),
    // The bolt the first take-back kept is still stored, so it is still counted.
    Story.state(life, { status: "TakenBack", inForce: 1, removed: 1, kept: 0 }),
    Story.then(crateLife, ItemRemoved.Event.make({ importId })),
    Story.then(boltLife, ...(input.replaces ? [restoredOf(importId)] : [])),
    Story.state(boltLife, { status: "Stored", version: boltVersion }),
    Story.saga(
      TakeBackItems,
      `takeback:${importId}:5`,
      WalkStatus.Completed({ result: TakeBackWalk.make(Struct.assign(walk, { keptRows: [] })) })
    )
  )
})

/**
 * One take-back of an import whose two confirms both replaced the bolt: the first put it from its first version on the
 * second, the import was opened again without a take-back, its row was changed, and the second confirm put the bolt on
 * the third. The bolt goes back a version at a time, the latest replace first: the other way round, the first restore
 * finds a version it did not write, keeps the bolt, and leaves it on the second.
 */
const replacedTwice = Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
  const update = yield* A.findFirst(plan.rows, PlannedRow.guards.Update).pipe(Effect.fromOption, Effect.orDie)
  const older = yield* A.findFirst(confirmStock, (item) => item.sku === update.sku).pipe(
    Effect.fromOption,
    Effect.orDie
  )
  const changed = PlannedRow.cases.Update.make(
    Struct.assign(update, { item: ItemFields.make(Struct.assign(update.item, { name: "Changed after the reopen" })) })
  )
  const first = { version: "reviewed", fields: yield* itemText.encodeEffect(fieldsOf(older)).pipe(Effect.orDie) }
  const second = {
    version: `${confirmId}/${update.rowNumber}/0`,
    fields: yield* itemText.encodeEffect(update.item).pipe(Effect.orDie)
  }
  const third = {
    version: `${secondConfirm}/${update.rowNumber}/0`,
    fields: yield* itemText.encodeEffect(changed.item).pipe(Effect.orDie)
  }
  const story = storyOver([
    { commandId: confirmId, seen: 0, plan: ConfirmPlan.make({ draft: importId, rows: [update] }) },
    { commandId: secondConfirm, seen: 2, plan: ConfirmPlan.make({ draft: importId, rows: [changed] }) }
  ])
  const life = Import.ref(importId)
  const boltLife = Item.ref(`${organizationId}/${update.sku}`)
  const counts = { created: 0, updated: 1, already: 0, notImported: 0 }
  const walk = { removed: 0, restored: 2, kept: 0, keptReplaced: 0 }
  yield* story(
    Story.given(
      boltLife,
      ItemCreated.Event.make({
        ...first,
        organizationId,
        createdBy: by,
        importId: seedImport,
        confirm: "seed",
        row: 1,
        part: 0
      }),
      ItemReplaced.Event.make({
        ...second,
        importId,
        confirm: confirmId,
        was: first.fields,
        wasVersion: first.version,
        by
      }),
      ItemReplaced.Event.make({
        ...third,
        importId,
        confirm: secondConfirm,
        was: second.fields,
        wasVersion: second.version,
        by
      })
    ),
    Story.given(
      life,
      ImportStaged.Event.make({ organizationId, by, rows: 1, fileName: "twice.csv", columns: "by heading" }),
      ImportConfirmed.Event.make({ ...counts, change: 1, plan: confirmId, by }),
      ItemsWritten.Event.make({ plan: confirmId, created: 0, updated: 1, skipped: [] }),
      ImportReopened.Event.make({ change: 2, by }),
      ImportConfirmed.Event.make({ ...counts, change: 3, plan: secondConfirm, by }),
      ItemsWritten.Event.make({ plan: secondConfirm, created: 0, updated: 1, skipped: [] })
    ),
    Story.provide(CurrentActor, owner),
    Story.when(TakeBackImport.Command.make({ importId, seen: 3, kept: 0, keptReplaced: 0 })),
    Story.then(
      life,
      ImportTakenBack.Event.make({ ...walk, by, change: 4, since: 0 }),
      ItemsTakenBack.Event.make({
        ...walk,
        by,
        takeBack: 4,
        keptRows: [],
        undoneRows: [RowId.make(`row-${update.rowNumber}`)]
      })
    ),
    Story.then(
      boltLife,
      ItemRestored.Event.make({ ...second, importId }),
      ItemRestored.Event.make({ ...first, importId })
    ),
    Story.state(boltLife, { ...first, status: "Stored" }),
    Story.saga(
      TakeBackItems,
      `takeback:${importId}:4`,
      WalkStatus.Completed({
        result: TakeBackWalk.make({ ...walk, keptRows: [], undoneRows: [RowId.make(`row-${update.rowNumber}`)] })
      })
    )
  )
})

it.effect("one take-back puts back an item two confirms of the import replaced, the latest replace first", () =>
  replacedTwice()
)

describe("TakeBackItems, an import taken back a second time", () => {
  it.effect("an item the first take-back kept, already there at the second confirm, stays stored", () =>
    secondTakeBack({ replaces: false })
  )

  it.effect("an item the first take-back kept, replaced by the second confirm, is put back and stays stored", () =>
    secondTakeBack({ replaces: true })
  )
})

describe("TakeBackItems, started by TakeBackItemsOnTakenBack", () => {
  it.effect(
    "writes one file per completed press and never repeats the walk on restart",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const run = yield* walkedAfter("Replaced")
      const ready = yield* A.findFirst(plan.rows, PlannedRow.guards.Ready).pipe(Effect.fromOption, Effect.orDie)
      const update = yield* A.findFirst(plan.rows, PlannedRow.guards.Update).pipe(Effect.fromOption, Effect.orDie)
      const created = CatalogueAction.cases.Created.make({ version: `${confirmId}/2/0`, fields: ready.item })
      const updated = CatalogueAction.cases.Updated.make({ version: `${confirmId}/3/0`, fields: update.item })
      expect(run.history).toEqual([
        {
          key: { organizationId, importId, change: 1 },
          result: CatalogueResult.cases.ImportIn.make({ created: 1, updated: 1, already: 1, notImported: 1 }),
          actions: [created, updated]
        },
        {
          key: { organizationId, importId, change: 2 },
          result: CatalogueResult.cases.ImportTakenBack.make({ removed: 1, restored: 0, kept: 0, keptReplaced: 1 }),
          actions: [
            CatalogueAction.cases.Kept.make({ sku: run.replaced, after: updated.version, why: "ReplacedChangedSince" }),
            CatalogueAction.cases.Removed.make({ sku: run.created, after: created.version })
          ]
        }
      ])
    })
  )
  it.effect(
    "an edited replacement is kept and named by its row; the created item is removed; the numbers are the walk's",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const run = yield* walkedAfter("Replaced")
      const walked = {
        removed: 1,
        restored: 0,
        kept: 0,
        keptReplaced: 1,
        keptRows: [{ row: "row-3", why: "ReplacedChangedSince" }]
      }
      expect(run.status).toMatchObject({ result: walked })
      // `ItemsTakenBack` carried the walk's numbers: the import holds them, and the walk is recorded.
      expect(ImportState.guards.TakenBack(run.life)).toBe(true)
      expect(run.life).toMatchObject({ tookBackAt: 2, walkedAt: 2, removed: 1, kept: 0, inForce: 0 })
      expect(ImportState.itemsBeingTakenBack(run.life)).toBe(false)
      // The created item is gone; the edited bolt keeps Dana's edit.
      expect(HashMap.has(run.rows, `${organizationId}/${run.created}`)).toBe(false)
      expect(HashMap.get(run.rows, `${organizationId}/${run.replaced}`)).toMatchObject(O.some({ version: "edited" }))
      // ImportBatches: the take-back's counts, the kept row named, the created row taken back, the line at the walk.
      const batch = run.batches.batches.pipe(HashMap.get(confirmId), O.getOrThrow)
      const takeBack = O.getOrThrow(batch.takeBack)
      expect(takeBack.counts).toEqual(O.some(TakeBackCounts.make({ removed: 1, restored: 0, kept: 1 })))
      expect(DateTime.Equivalence(takeBack.at, run.pressedAt)).toBe(true)
      const outcomes = run.batches.outcomes.pipe(HashMap.get(importId), O.getOrThrow)
      expect(A.map(A.take(outcomes, 2), ({ outcome, reason }) => [outcome, reason])).toEqual([
        ["TakenBack", ""],
        ["Updated", OutcomeReason.cases.KeptChangedSince.make({ sku: run.replaced })]
      ])
      // The test's clock is moved on by more than a minute while the walk goes, so it is said to be late.
      const line = O.getOrThrow(A.last(run.batches.lines))
      expect([line.action, line.byName, line.detail]).toEqual([
        "FinishedACutOffTakeBack",
        "Member ana",
        `${confirmTable.fileName}: removed 1 item, kept 1 that had changed since`
      ])
      expect(DateTime.isGreaterThan(line.at, run.pressedAt)).toBe(true)
      // Started again under the same key: the same run, and no command sent.
      expect(run.restartCommits).toBe(0)
      expect(run.restatus).toMatchObject({ result: walked })
    })
  )

  it.effect(
    "with nothing edited, the created item is removed and the replaced one put back as it was",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const run = yield* walkedAfter("None")
      expect(run.status).toMatchObject({
        result: { removed: 1, restored: 1, kept: 0, keptReplaced: 0, keptRows: [] }
      })
      expect(HashMap.get(run.rows, `${organizationId}/${run.replaced}`)).toMatchObject(O.some({ version: "reviewed" }))
      const outcomes = run.batches.outcomes.pipe(HashMap.get(importId), O.getOrThrow)
      expect(A.map(A.take(outcomes, 2), ({ outcome }) => outcome)).toEqual(["TakenBack", "TakenBack"])
      expect(O.map(A.last(run.batches.lines), ({ detail }) => detail)).toEqual(
        O.some(`${confirmTable.fileName}: removed 1 item, restored 1 item it had replaced`)
      )
    })
  )

  it.effect(
    "an edited created item is kept, counted kept and named by its row, never counted removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const run = yield* walkedAfter("Created")
      expect(run.status).toMatchObject({
        result: {
          removed: 0,
          restored: 1,
          kept: 1,
          keptReplaced: 0,
          keptRows: [{ row: "row-2", why: "CreatedChangedSince" }]
        }
      })
      expect(run.life).toMatchObject({ removed: 0, kept: 1, inForce: 1 })
      expect(HashMap.get(run.rows, `${organizationId}/${run.created}`)).toMatchObject(O.some({ version: "edited" }))
      const outcomes = run.batches.outcomes.pipe(HashMap.get(importId), O.getOrThrow)
      expect(A.map(A.take(outcomes, 2), ({ outcome, reason }) => [outcome, reason])).toEqual([
        ["Created", OutcomeReason.cases.KeptChangedSince.make({ sku: run.created })],
        ["TakenBack", ""]
      ])
    })
  )
})

/** Delivers what is queued on `memory`, then a tenth of a second passes. */
const tickOf = (memory: ReturnType<typeof InMemory.make>): Effect.Effect<void> =>
  memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))

/** The take-back's model on `memory`, over `rows`, its walk being `walk`. */
const modelOver = (input: {
  readonly memory: ReturnType<typeof InMemory.make>
  readonly walk: typeof TakeBackItemsLive
  readonly rows: Layer.Layer<ItemRowStore | ItemRowsMemory>
}) =>
  Layer.build(
    TakeBackModel.layer(
      Layer.mergeAll(
        CreateItemsLive,
        input.walk,
        ItemRowsLive,
        ImportBatchesLive,
        WriteOnConfirmLive,
        TakeBackItemsOnTakenBackLive
      )
    ).pipe(
      Layer.provide(input.memory.layer),
      Layer.provide(EveryoneStillIn),
      Layer.provideMerge(importBatchesMemory),
      Layer.provideMerge(Layer.provideMerge(HeldItemsMemory, input.rows)),
      Layer.provideMerge(ConfirmPlanStoreMemory)
    )
  ).pipe(Effect.orDie)

// Seventy new items: more than one piece of the walk's 64.
const manyImport = ImportId.make("00000000-0000-4000-8000-000000000231")
const manyConfirm = ConfirmId.make("00000000-0000-4000-8000-000000000232")
const manyPlan = confirmPlan({
  draft: manyImport,
  review: review({
    formatters: englishReviewFormatters,
    table: stagedTableOf({
      fileName: "many.csv",
      headings: ["SKU", "Name", "Category", "Unit", "Cost"],
      lines: A.makeBy(70, (index) => ({
        SKU: `CCC-${Str.padStart(4, "0")(`${index + 1}`)}`,
        Name: `Part ${index + 1}`,
        Category: "components",
        Unit: "EA",
        Cost: "1"
      }))
    }),
    itemsOf: itemsOfRow,
    choices: [],
    createdIds: [],
    takenKeys: [],
    suggestions: [],
    decisions: {},
    storedItems: []
  }),
  authors: {}
})

/** Seventy items confirmed and written, on `rows`: what a test of the walk reads. */
type ManyWritten = {
  readonly imports: Context.Service.Shape<typeof Import>
  readonly items: Context.Service.Shape<typeof Item>
  readonly rows: Context.Service.Shape<typeof ItemRowsMemory>
  readonly batches: Context.Service.Shape<typeof ImportBatchesMemory>
  /** The trouble the walk's own clients are in: none at first. */
  readonly trouble: SagaTrouble
  /** The walk's status, read when it is run. */
  readonly walk: Effect.Effect<unknown, StorageUnavailable, Scope.Scope>
  /** Delivers what is queued, then a tenth of a second passes. */
  readonly tick: Effect.Effect<void>
  /** The first ready row's item, to make a nudge from. */
  readonly first: ItemFields
}

/**
 * Builds the take-back's model on `memory` over `rows`, stages and confirms the seventy items of `manyPlan`, and lets
 * them be written. Take back is not pressed yet.
 */
const manyWritten = Effect.fnUntraced(function* (input: {
  readonly memory: ReturnType<typeof InMemory.make>
  readonly rows: Layer.Layer<ItemRowStore | ItemRowsMemory>
}): Effect.fn.Return<ManyWritten, StorageUnavailable, Scope.Scope> {
  const trouble = yield* sagaTrouble()
  const model = yield* modelOver({
    memory: input.memory,
    walk: TakeBackItemsLive.pipe(Layer.provide(trouble.clients)),
    rows: input.rows
  })
  const imports = Context.get(model, Import)
  const tick = tickOf(input.memory)
  const ready = A.filter(manyPlan.rows, PlannedRow.guards.Ready)
  expect(ready).toHaveLength(70)
  const first = yield* Effect.fromOption(A.head(ready)).pipe(Effect.orDie)
  yield* Context.get(model, ConfirmPlanStore).stage({
    organizationId,
    plan: StagedConfirmPlan.make({
      commandId: manyConfirm,
      seen: 0,
      planAt: 0,
      shown: "the plan",
      digest: "the plan",
      plan: manyPlan,
      replacements: []
    })
  })
  yield* imports
    .import(
      Import.ref(manyImport),
      [ImportStaged.Event.make({ organizationId, fileName: "many.csv", rows: 70, columns: "by heading", by })],
      { commandId: "stage-many" }
    )
    .pipe(Effect.orDie)
  yield* imports
    .send(
      ConfirmImport.Command.make({
        importId: manyImport,
        planId: manyConfirm,
        seen: 0,
        planAt: 0,
        shown: "the plan",
        plan: "the plan",
        created: 70,
        updated: 0,
        already: 0,
        notImported: 0
      }),
      { commandId: manyConfirm }
    )
    .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
  yield* Effect.repeat(tick, { times: 6 })
  const rows = Context.get(model, ItemRowsMemory)
  const written = yield* Ref.get(rows.ref)
  expect(HashMap.size(written.rows)).toBe(70)
  return {
    imports,
    items: Context.get(model, Item),
    rows,
    batches: Context.get(model, ImportBatchesMemory),
    trouble,
    walk: Context.get(model, TakeBackItems).get(`takeback:${manyImport}:2`).status,
    tick,
    first: first.item
  }
})

/** Presses Take back on the seventy items, as their owner, on the change the confirm made. */
const takeBackMany = (imports: Context.Service.Shape<typeof Import>) =>
  imports
    .send(TakeBackImport.Command.make({ importId: manyImport, seen: 1, kept: 0, keptReplaced: 0 }))
    .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)

describe("TakeBackItems, a walk longer than one piece", () => {
  it.effect(
    "takes a piece's items back side by side and waits for their stored rows once a piece, not once an item",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const memory = InMemory.make({ manual: true })
      // From the press on, how many commits each write of `ItemRows` finds already made.
      const counting = yield* Ref.make(false)
      const commitsAtWrite = yield* Ref.make<ReadonlyArray<number>>([])
      const countedRows = ItemRowStore.pipe(
        Effect.service,
        Effect.map((inner) =>
          ItemRowStore.of({
            ...inner,
            write: dual(
              2,
              Effect.fn("ItemRowStore.write")(function* (
                writes: ReadonlyArray<ItemRowWrite>,
                organizationId: string
              ): Effect.fn.Return<void, StorageUnavailable> {
                const pressed = yield* Ref.get(counting)
                if (pressed) {
                  yield* Ref.update(commitsAtWrite, A.append(memory.control.commits.length))
                }
                yield* inner.write(writes, organizationId)
              })
            )
          })
        ),
        Layer.effect(ItemRowStore),
        Layer.provideMerge(itemRowsMemory)
      )
      const many = yield* manyWritten({ memory, rows: countedRows })
      yield* takeBackMany(many.imports)
      const press = memory.control.commits.length
      yield* Ref.set(counting, true)
      yield* Effect.repeat(many.tick, { times: 8 })
      const status = yield* many.walk
      expect(status).toMatchObject({
        result: { removed: 70, restored: 0, kept: 0, keptReplaced: 0, keptRows: [] }
      })
      const life = yield* many.imports.get(Import.ref(manyImport))
      expect(life).toMatchObject({ walkedAt: 2, removed: 70, inForce: 0 })
      const left = yield* Ref.get(many.rows.ref)
      expect(HashMap.size(left.rows)).toBe(0)
      // The first row taken out is written once the whole first piece is sent: an item does not wait for the one
      // before it. One at a time, it would find one removal committed since the press.
      const seen = yield* Ref.get(commitsAtWrite)
      expect(seen).toHaveLength(70)
      expect(O.map(A.head(seen), (commits) => commits - press)).toEqual(O.some(64))
    }, Effect.scoped)
  )

  it.effect(
    "a take-back's walk is not recorded before ItemRows no longer has the rows of the items it removed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const memory = InMemory.make({ manual: true })
      const held = yield* heldItemRows()
      const many = yield* manyWritten({ memory, rows: held.layer })
      yield* held.hold
      yield* takeBackMany(many.imports)
      // Eight rounds of a tenth of a second: far inside the walk's minute of patience for a piece's rows.
      yield* Effect.repeat(many.tick, { times: 8 })
      // The first piece's items are removed, but `ItemRows` still has their rows: the walk still waits.
      const waiting = yield* many.imports.get(Import.ref(manyImport))
      expect(waiting).toMatchObject({ tookBackAt: 2, walkedAt: 0 })
      expect(ImportState.itemsBeingTakenBack(waiting)).toBe(true)
      // `ItemRows` let through: the organization's next item event hands it the refused batch again.
      yield* held.letThrough
      const nudge = yield* nudgeOf({ organizationId, item: many.first })
      yield* many.items.send(nudge).pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
      yield* Effect.repeat(many.tick, { times: 8 })
      const walked = yield* many.imports.get(Import.ref(manyImport))
      expect(walked).toMatchObject({ walkedAt: 2, removed: 70, inForce: 0 })
      expect(ImportState.itemsBeingTakenBack(walked)).toBe(false)
      // No item of the import is left with a row: only the nudge's.
      const left = yield* Ref.get(many.rows.ref)
      expect(A.fromIterable(HashMap.keys(left.rows))).toEqual([`${organizationId}/ZZZ-0001`])
    }, Effect.scoped)
  )

  it.effect(
    "a take-back stopped for twenty minutes after its first piece takes the rest back, and nothing is counted twice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const clock = yield* Clock.Clock
      const memory = InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() })
      const held = yield* heldItemRows()
      const many = yield* manyWritten({ memory, rows: held.layer })
      yield* takeBackMany(many.imports)
      const stored = many.rows.ref.pipe(
        Ref.get,
        Effect.map(({ rows }) => HashMap.size(rows))
      )
      // The first piece's 64 items are out, and their rows with them. The six of the second are still stored.
      yield* Effect.repeat(memory.control.drain.pipe(Effect.andThen(stored)), { until: (left) => left === 6, times: 9 })
      yield* held.hold
      const moment = Effect.yieldNow
      yield* memory.control.drain.pipe(Effect.andThen(moment), Effect.forever, Effect.forkScoped)
      yield* Effect.repeat(TestClock.adjust("5 seconds").pipe(Effect.andThen(moment)), { times: 240 })
      const stopped = yield* many.imports.get(Import.ref(manyImport))
      expect(stopped).toMatchObject({ tookBackAt: 2, walkedAt: 0 })
      const left = yield* stored
      expect(left).toBe(6)
      expect(memory.control.deaths).toEqual([])
      yield* held.letThrough
      const nudge = yield* nudgeOf({ organizationId, item: many.first })
      yield* many.items.send(nudge).pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
      const walked = yield* many.imports.get(Import.ref(manyImport)).pipe(
        Effect.tap(() => TestClock.adjust("2 seconds").pipe(Effect.andThen(moment))),
        Effect.repeat({ until: (state) => !ImportState.itemsBeingTakenBack(state), times: 300 })
      )
      expect(walked).toMatchObject({ walkedAt: 2, removed: 70, kept: 0, inForce: 0 })
      const status = yield* many.walk
      expect(status).toMatchObject({
        result: { removed: 70, restored: 0, kept: 0, keptReplaced: 0, keptRows: [] }
      })
      // Only the nudge's item is left, and the take-back is one line with the whole count.
      const rows = yield* Ref.get(many.rows.ref)
      expect(A.fromIterable(HashMap.keys(rows.rows))).toEqual([`${organizationId}/ZZZ-0001`])
      yield* Effect.repeat(TestClock.adjust("2 seconds").pipe(Effect.andThen(moment)), { times: 5 })
      const batches = yield* Ref.get(many.batches.ref)
      const said = A.filter(batches.lines, ({ detail }) => Str.includes("removed")(detail))
      expect(A.map(said, ({ detail }) => detail)).toEqual(["many.csv: removed 70 items"])
    }, Effect.scoped)
  )
})

describe("TakeBackItems, when an object it needs cannot be reached", () => {
  it.effect.each([
    { trouble: "ItemsDown", what: "the items die with a bare error" },
    { trouble: "ImportDown", what: "the import's read dies with a bare error" }
  ] as const)(
    "$what for twenty minutes: the import is taken back once they answer",
    Effect.fnUntraced(function* ({ trouble }): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const clock = yield* Clock.Clock
      const memory = InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() })
      const many = yield* manyWritten({ memory, rows: itemRowsMemory })
      yield* many.trouble.set(trouble)
      yield* takeBackMany(many.imports)
      const moment = Effect.yieldNow
      yield* memory.control.drain.pipe(Effect.andThen(moment), Effect.forever, Effect.forkScoped)
      yield* Effect.repeat(TestClock.adjust("5 seconds").pipe(Effect.andThen(moment)), { times: 240 })
      const stopped = yield* many.imports.get(Import.ref(manyImport))
      expect(stopped).toMatchObject({ tookBackAt: 2, walkedAt: 0 })
      expect(memory.control.deaths).toEqual([])
      yield* many.trouble.set("None")
      const walked = yield* many.imports.get(Import.ref(manyImport)).pipe(
        Effect.tap(() => TestClock.adjust("2 seconds").pipe(Effect.andThen(moment))),
        Effect.repeat({ until: (state) => !ImportState.itemsBeingTakenBack(state), times: 300 })
      )
      expect(walked).toMatchObject({ walkedAt: 2, removed: 70, kept: 0, inForce: 0 })
    }, Effect.scoped)
  )

  it.effect(
    "a take-back whose organization departs after its items were read ends quietly, and is not a run that died",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const clock = yield* Clock.Clock
      const memory = InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() })
      const many = yield* manyWritten({ memory, rows: itemRowsMemory })
      yield* many.trouble.set("ItemsDown")
      yield* takeBackMany(many.imports)
      const moment = Effect.yieldNow
      yield* memory.control.drain.pipe(Effect.andThen(moment), Effect.forever, Effect.forkScoped)
      yield* Effect.repeat(TestClock.adjust("5 seconds").pipe(Effect.andThen(moment)), { times: 12 })
      yield* many.trouble.set("Departed")
      yield* Effect.repeat(TestClock.adjust("5 seconds").pipe(Effect.andThen(moment)), { times: 60 })
      const status = yield* many.walk
      expect(status).toEqual(
        WalkStatus.Completed({
          result: TakeBackWalk.make({ removed: 0, restored: 0, kept: 0, keptReplaced: 0, keptRows: [] })
        })
      )
      expect(memory.control.deaths).toEqual([])
    }, Effect.scoped)
  )
})

// Twelve rows of one SKU, each with its own name: more than the ten a take-back once stopped at.
const chainImport = ImportId.make("00000000-0000-4000-8000-000000000241")
const chainSku = "DDD-0001"
const chainRows = A.range(2, 13)
const chainTable = stagedTableOf({
  fileName: "chain.csv",
  headings: ["SKU", "Name", "Category", "Unit", "Cost"],
  lines: A.map(chainRows, (rowNumber) => ({
    SKU: chainSku,
    Name: `Replacement on row ${rowNumber}`,
    Category: "components",
    Unit: "EA",
    Cost: "1"
  }))
})
const chainConfirm = (rowNumber: number) =>
  ConfirmId.make(`00000000-0000-4000-8000-0000000003${Str.padStart(2, "0")(`${rowNumber}`)}`)

/** What a take-back leaves stored of its import. */
type TookBack = {
  readonly status: unknown
  readonly batches: ImportBatchesState
  readonly outcomes: ReadonlyArray<BatchOutcome>
}

/** What a test presses on one import that is confirmed, reopened and confirmed again. */
type Reopening = {
  readonly items: Context.Service.Shape<typeof Item>
  /** The organization's stored row of a SKU. */
  readonly stored: (sku: string) => Effect.Effect<O.Option<ItemRow>>
  /** Stores an item from another import, before this one. */
  readonly seed: (item: ItemFields) => Effect.Effect<void>
  /** Confirms the file as its review reads with these decisions, reopening it first when it was confirmed before. */
  readonly confirm: (press: {
    readonly commandId: ConfirmId
    readonly turn: number
    readonly decisions: SavedDecisions
  }) => Effect.Effect<ConfirmPlan, StorageUnavailable>
  /** Takes the import back once, after so many confirms, and gives what is stored of it. */
  readonly takeBack: (confirms: number) => Effect.Effect<TookBack, StorageUnavailable>
  readonly outcomes: Effect.Effect<ReadonlyArray<BatchOutcome>>
  readonly life: Effect.Effect<ImportState.State, StorageUnavailable>
  /** Delivers what is queued. */
  readonly settled: Effect.Effect<void>
}

/** Stages `table` as import `of` on a take-back model of its own. */
const reopeningOf = Effect.fnUntraced(function* (input: {
  readonly of: ImportId
  readonly table: StagedTable
}): Effect.fn.Return<Reopening, StorageUnavailable, Scope.Scope> {
  const { of, table } = input
  const memory = InMemory.make({ manual: true })
  const model = yield* modelOver({ memory, walk: TakeBackItemsLive, rows: itemRowsMemory })
  const imports = Context.get(model, Import)
  const items = Context.get(model, Item)
  const rows = Context.get(model, ItemRowsMemory)
  const batches = Context.get(model, ImportBatchesMemory)
  const settled = Effect.repeat(tickOf(memory), { times: 6 })
  const heldRows = rows.ref.pipe(
    Ref.get,
    Effect.map((state) => state.rows)
  )
  const stored: Reopening["stored"] = (sku) => Effect.map(heldRows, HashMap.get(`${organizationId}/${sku}`))
  const outcomes = batches.ref.pipe(
    Ref.get,
    Effect.flatMap((state) => state.outcomes.pipe(HashMap.get(of), Effect.fromOption)),
    Effect.orDie,
    Effect.map(A.sortWith(({ rowNumber }) => rowNumber, Order.Number))
  )
  yield* imports
    .import(
      Import.ref(of),
      [
        ImportStaged.Event.make({
          organizationId,
          fileName: table.fileName,
          rows: table.rows.length,
          columns: "by heading",
          by
        })
      ],
      { commandId: `stage-${table.fileName}` }
    )
    .pipe(Effect.orDie)
  const seed: Reopening["seed"] = Effect.fnUntraced(function* (item: ItemFields): Effect.fn.Return<void> {
    const fields = yield* itemText.encodeEffect(item).pipe(Effect.orDie)
    yield* items
      .send(
        CreateItem.Command.make({
          organizationId,
          sku: item.sku,
          fields,
          version: "original",
          importId: seedImport,
          confirm: "seed",
          row: 1,
          part: 0
        })
      )
      .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
    yield* settled
  })
  const confirm: Reopening["confirm"] = Effect.fnUntraced(function* ({
    commandId,
    decisions,
    turn
  }): Effect.fn.Return<ConfirmPlan, StorageUnavailable> {
    const seen = turn * 2
    if (turn > 0) {
      yield* imports
        .send(ReopenImport.Command.make({ importId: of, seen: seen - 1 }))
        .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
    }
    const held = yield* Effect.map(heldRows, (all) => all.pipe(HashMap.values, A.fromIterable))
    const storedItems = yield* Effect.forEach(held, (row) => ItemFields.FromJson.decodeEffect(row.fields), {
      concurrency: 1
    }).pipe(Effect.orDie)
    const mine = A.filter(held, (row) => row.importId === of)
    const plan = confirmPlan({
      draft: of,
      review: review({
        formatters: englishReviewFormatters,
        table,
        itemsOf: itemsOfRow,
        choices: [],
        createdIds: A.map(mine, ({ row }) => `row-${row}`),
        takenKeys: [],
        suggestions: [],
        decisions,
        storedItems
      }),
      authors: {}
    })
    // Every replaced item stands on the version the review read.
    const replacements = A.flatMap(A.filter(plan.rows, PlannedRow.guards.Update), ({ rowNumber, sku }: PlannedRow) =>
      A.map(
        A.filter(held, (one) => one.item === `${organizationId}/${sku}`),
        ({ version }) =>
          StagedReplacement.make({
            row: RowId.make(`row-${rowNumber}`),
            itemId: ItemId.make("00000000-0000-4000-8000-000000000003"),
            revision: turn + 1,
            version: O.some(version)
          })
      )
    )
    const pressed = { seen, planAt: seen, shown: "reviewed" }
    yield* Context.get(model, ConfirmPlanStore).stage({
      organizationId,
      plan: StagedConfirmPlan.make({ ...pressed, commandId, digest: "reviewed", plan, replacements })
    })
    yield* imports
      .send(
        ConfirmImport.Command.make({
          ...pressed,
          importId: of,
          planId: commandId,
          plan: "reviewed",
          created: A.countBy(plan.rows, PlannedRow.guards.Ready),
          updated: A.countBy(plan.rows, PlannedRow.guards.Update),
          already: A.countBy(plan.rows, PlannedRow.guards.Already),
          notImported: A.countBy(plan.rows, PlannedRow.guards.NotImported)
        }),
        { commandId }
      )
      .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
    yield* settled
    return plan
  })
  const takeBack: Reopening["takeBack"] = Effect.fnUntraced(function* (
    confirms: number
  ): Effect.fn.Return<TookBack, StorageUnavailable> {
    const seen = confirms * 2 - 1
    yield* imports
      .send(TakeBackImport.Command.make({ importId: of, seen, kept: 0, keptReplaced: 0 }))
      .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
    yield* settled
    const status = yield* Context.get(model, TakeBackItems).get(`takeback:${of}:${seen + 1}`).status
    const state = yield* Ref.get(batches.ref)
    const became = yield* outcomes
    return { status, batches: state, outcomes: became }
  })
  return {
    items,
    stored,
    seed,
    confirm,
    takeBack,
    outcomes,
    life: imports.get(Import.ref(of)),
    settled: Effect.asVoid(settled)
  }
})

/** Dana's edit of a stored item, over the version it is on. */
const editedByDana = Effect.fnUntraced(function* (input: {
  readonly on: Reopening
  readonly sku: string
}): Effect.fn.Return<void> {
  const held = yield* Effect.flatMap(input.on.stored(input.sku), Effect.fromOption).pipe(Effect.orDie)
  const fields = yield* ItemFields.FromJson.decodeEffect(held.fields).pipe(
    Effect.map((item) => ItemFields.make(Struct.assign(item, { name: "Edited by Dana" }))),
    Effect.flatMap(itemText.encodeEffect),
    Effect.orDie
  )
  yield* input.on.items
    .send(
      ReplaceItem.Command.make({
        organizationId,
        sku: input.sku,
        expect: held.version,
        fields,
        version: "edited",
        importId: seedImport,
        confirm: "edit"
      })
    )
    .pipe(Effect.provideService(CurrentActor, editor), Effect.orDie)
  yield* input.on.settled
})

const became = (outcomes: ReadonlyArray<BatchOutcome>) =>
  A.map(outcomes, ({ outcome, rowNumber }) => [rowNumber, outcome])

const twiceImport = ImportId.make("00000000-0000-4000-8000-000000000251")
// The crate is new, the bolt replaces a stored one, the nut is stored as the file has it, and two rows have no name.
const twiceTable = stagedTableOf({
  fileName: "twice.csv",
  headings: ["SKU", "Name", "Category", "Unit", "Cost"],
  lines: [
    { SKU: "AAA-0001", Name: "Crate", Category: "packaging", Unit: "EA", Cost: "2" },
    { SKU: "AAA-0002", Name: "Bolt", Category: "components", Unit: "EA", Cost: "1" },
    { SKU: "AAA-0003", Name: "Nut", Category: "components", Unit: "EA", Cost: "1" },
    { SKU: "AAA-0004", Name: "", Category: "components", Unit: "EA", Cost: "1" },
    { SKU: "AAA-0005", Name: "", Category: "components", Unit: "EA", Cost: "1" }
  ]
})

describe("TakeBackItems, an import confirmed, reopened, settled further and confirmed again", () => {
  it.effect(
    "one take-back reads taken back on every row it undid, whichever confirm wrote it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const twice = yield* reopeningOf({ of: twiceImport, table: twiceTable })
      yield* Effect.forEach(confirmStock, (item) => twice.seed(fieldsOf(item)), { concurrency: 1, discard: true })
      const replaces = { "row-3": RowDecision.fromFlags({ stored: "Replace" }) }
      yield* twice.confirm({ commandId: confirmId, turn: 0, decisions: replaces })
      const first = yield* twice.outcomes
      expect(became(first)).toEqual([
        [2, "Created"],
        [3, "Updated"],
        [4, "Already"],
        [5, "NotImported"],
        [6, "NotImported"]
      ])
      const named = { "row-5": RowDecision.fromFlags({ edits: { name: "Washer" } }) }
      yield* twice.confirm({ commandId: secondConfirm, turn: 1, decisions: { ...replaces, ...named } })
      const second = yield* twice.outcomes
      // Nothing more was written for the crate and the bolt: the second confirm finds them there.
      expect(became(second)).toEqual([
        [2, "Already"],
        [3, "Already"],
        [4, "Already"],
        [5, "Created"],
        [6, "NotImported"]
      ])
      const back = yield* twice.takeBack(2)
      expect(back.status).toMatchObject({ result: { removed: 2, restored: 1, kept: 0, keptReplaced: 0 } })
      expect(O.map(A.last(back.batches.lines), ({ detail }) => detail)).toEqual(
        O.some("twice.csv: removed 2 items, restored 1 item it had replaced")
      )
      expect(became(back.outcomes)).toEqual([
        [2, "TakenBack"],
        [3, "TakenBack"],
        [4, "Already"],
        [5, "TakenBack"],
        [6, "NotImported"]
      ])
      // Only the rows the first confirm wrote are named: the last one's say themselves that it wrote them.
      expect(back.status).toMatchObject({ result: { undoneRows: ["row-3", "row-2"] } })
    }, Effect.scoped)
  )

  it.effect(
    "a row it kept says so, whether a later confirm found it there or replaced it over the edit",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const twice = yield* reopeningOf({ of: twiceImport, table: twiceTable })
      yield* Effect.forEach(confirmStock, (item) => twice.seed(fieldsOf(item)), { concurrency: 1, discard: true })
      const decisions = { "row-3": RowDecision.fromFlags({ stored: "Replace" }) }
      yield* twice.confirm({ commandId: confirmId, turn: 0, decisions })
      yield* editedByDana({ on: twice, sku: "AAA-0001" })
      yield* editedByDana({ on: twice, sku: "AAA-0002" })
      yield* twice.confirm({ commandId: secondConfirm, turn: 1, decisions })
      const second = yield* twice.outcomes
      expect(became(A.take(second, 2))).toEqual([
        [2, "Already"],
        [3, "Updated"]
      ])
      const back = yield* twice.takeBack(2)
      // The second replacement of the bolt is put back, onto Dana's edit; the first is kept under it.
      expect(back.status).toMatchObject({
        result: { removed: 0, restored: 1, kept: 1, keptReplaced: 1, undoneRows: [] }
      })
      expect(A.map(A.take(back.outcomes, 2), ({ outcome, reason }) => [outcome, reason])).toEqual([
        ["Already", OutcomeReason.cases.KeptChangedSince.make({ sku: "AAA-0001" })],
        ["Updated", OutcomeReason.cases.KeptChangedSince.make({ sku: "AAA-0002" })]
      ])
    }, Effect.scoped)
  )

  it.effect(
    "an import confirmed once and taken back names no row, so its event is stored as it always was",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable | S.SchemaError, Scope.Scope> {
      const once = yield* reopeningOf({ of: twiceImport, table: twiceTable })
      yield* once.confirm({ commandId: confirmId, turn: 0, decisions: {} })
      const back = yield* once.takeBack(1)
      expect(back.status).toMatchObject({ result: { removed: 3, undoneRows: [] } })
      expect(became(A.take(back.outcomes, 3))).toEqual([
        [2, "TakenBack"],
        [3, "TakenBack"],
        [4, "TakenBack"]
      ])
    }, Effect.scoped)
  )
})

describe("TakeBackItems, one item replaced by every row of a file in turn", () => {
  it.effect(
    "one take-back walks all twelve replacements back, and the item is as it was before the first",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const chain = yield* reopeningOf({ of: chainImport, table: chainTable })
      const itemAt = Item.ref(`${organizationId}/${chainSku}`)
      const bolt = yield* Effect.fromOption(A.head(confirmStock)).pipe(Effect.orDie)
      yield* chain.seed(ItemFields.make(Struct.assign(fieldsOf(bolt), { sku: chainSku, name: "Before the import" })))
      const before = yield* chain.stored(chainSku)
      const stateBefore = yield* chain.items.get(itemAt)
      // Keeps one row over the others and replaces the stored item with it.
      const replaceWith = Effect.fnUntraced(function* (rowNumber: number): Effect.fn.Return<void, StorageUnavailable> {
        const commandId = chainConfirm(rowNumber)
        const decisions = { [`row-${rowNumber}`]: RowDecision.fromFlags({ kept: true, stored: "Replace" }) }
        const planned = yield* chain.confirm({ commandId, turn: rowNumber - 2, decisions })
        expect(A.map(A.filter(planned.rows, PlannedRow.guards.Update), (row) => row.rowNumber)).toEqual([rowNumber])
        const replaced = yield* chain.stored(chainSku)
        expect(replaced).toMatchObject(O.some({ version: `${commandId}/${rowNumber}/0` }))
      })
      yield* Effect.forEach(chainRows, (rowNumber) => replaceWith(rowNumber), { concurrency: 1, discard: true })
      const confirmed = yield* chain.life
      expect(confirmed).toMatchObject({ replaced: 12, changes: 23 })

      const back = yield* chain.takeBack(chainRows.length)
      expect(back.status).toMatchObject({
        result: { removed: 0, restored: 12, kept: 0, keptReplaced: 0, keptRows: [] }
      })
      const after = yield* chain.stored(chainSku)
      const stateAfter = yield* chain.items.get(itemAt)
      expect(after).toEqual(before)
      expect(stateAfter).toEqual(stateBefore)
      // Every one of the twelve confirms holds the take-back, with the walk's own counts.
      const reversed = back.batches.batches.pipe(HashMap.values, A.fromIterable)
      const counts = O.some(TakeBackCounts.make({ removed: 0, restored: 12, kept: 0 }))
      expect(A.map(reversed, ({ takeBack }) => O.flatMap(takeBack, (taken) => taken.counts))).toEqual(
        A.map(chainRows, () => counts)
      )
      expect(O.map(A.last(back.batches.lines), ({ detail }) => detail)).toEqual(
        O.some("chain.csv: removed 0 items, restored 12 items it had replaced")
      )
      // Each row's write was undone, so each reads taken back, whichever confirm wrote it.
      expect(became(back.outcomes)).toEqual(A.map(chainRows, (rowNumber) => [rowNumber, "TakenBack"]))
    }, Effect.scoped)
  )
})
