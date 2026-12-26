/**
 * The ready-row workflow on the same item and import aggregates their catalog hosts.
 *
 * @packageDocumentation
 */

import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestClock from "effect/testing/TestClock"
import * as DurableClock from "effect/workflow/DurableClock"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"
import type { StoryFailure } from "@alchemy.run/domain/Story"
import { Story } from "@alchemy.run/domain/Story"

import * as English from "@beep/locale/English"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { stampFor } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { CatalogMemoryRef } from "@inventory/catalog-domain/Catalog.memory"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { StagedReplacement } from "@inventory/catalog-domain/Confirm/values/StagedReplacement.value"
import { CatalogueHistory } from "@inventory/catalog-domain/Import/CatalogueHistory.external"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import { NotOpen } from "@inventory/catalog-domain/Import/Import.rejection"
import { ImportStore } from "@inventory/catalog-domain/Import/ImportStore.port"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as ReopenImport from "@inventory/catalog-domain/Import/commands/ReopenImport.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportReopened from "@inventory/catalog-domain/Import/events/ImportReopened.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ImportTakenBack from "@inventory/catalog-domain/Import/events/ImportTakenBack.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import {
  CatalogueEntry,
  CatalogueKey,
  CatalogueResult
} from "@inventory/catalog-domain/Import/values/CatalogueEntry.value"
import { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import { ItemWriteSkip } from "@inventory/catalog-domain/Import/values/ItemWriteTotals.value"
import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { ItemRowsMemory, itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import * as ReplaceItem from "@inventory/catalog-domain/Item/commands/ReplaceItem.command"
import type { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { Activity } from "@inventory/kernel/Activity"
import type { CurrentActor as KernelCurrentActor } from "@inventory/kernel/Actor"
import { ActivityId } from "@inventory/kernel/Ids"
import { OrganizationId } from "@inventory/kernel/Ids"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { CreateItems, CreateItemsLive } from "../src/Item/CreateItems.saga.ts"
import { ItemRows, ItemRowsLive } from "../src/Item/ItemRows.projection.ts"
import { WriteOnConfirm, WriteOnConfirmLive } from "../src/Item/WriteOnConfirm.policy.ts"
import { confirmStock, confirmTable, reviewForConfirm, unstocked } from "./confirmFixture.ts"
import { catalogOverTwin } from "./modelOverTwin.ts"
import type { SagaTrouble } from "./sagaTrouble.ts"
import { sagaTrouble } from "./sagaTrouble.ts"
import { as, heldItemRows, marcus, nudgeOf, stage, stagedTableOf, storedOfActor } from "./support.ts"

type ItemRun = ReturnType<Context.Service.Shape<typeof CreateItems>["get"]>
const ItemStatus = Data.taggedEnum<Effect.Success<ItemRun["status"]>>()

class CreateItemsModel extends Domain.Model("CreateItemsModel", {
  aggregates: [Import, Item],
  projections: [ItemRows],
  sagas: [CreateItems],
  policies: [WriteOnConfirm]
}) {}

it.effect(
  "a completed import retries beyond 400 seconds, stops on closure and never backfills an old press",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StoryFailure> {
    const organizationId = OrganizationId.make("org_prairie")
    const importId = ImportId.make("00000000-0000-4000-8000-000000000018")
    const confirmId = ConfirmId.make("00000000-0000-4000-8000-000000000019")
    const ref = Import.ref(importId)
    const by = "ana"
    const rows = A.filter(
      confirmPlan({ draft: importId, review: unstocked, authors: {} }).rows,
      PlannedRow.guards.NotImported
    )
    expect(rows).toHaveLength(1)
    const counts = { created: 0, updated: 0, already: 0, notImported: 1 }
    const entry = CatalogueEntry.make({
      key: CatalogueKey.make({ organizationId, importId, change: 1 }),
      result: CatalogueResult.cases.ImportIn.make(counts),
      actions: []
    })
    const plans = ConfirmPlanStoreMemory.pipe(
      Layer.tap((context) =>
        Context.get(context, ConfirmPlanStore)
          .stage({
            organizationId,
            plan: StagedConfirmPlan.make({
              commandId: confirmId,
              seen: 0,
              planAt: 0,
              shown: "reviewed",
              digest: "reviewed",
              replacements: [],
              plan: ConfirmPlan.make({ draft: importId, rows })
            })
          })
          .pipe(Effect.orDie)
      )
    )
    const story = Story.make(CreateItemsModel, {
      layer: Layer.mergeAll(CreateItemsLive, ItemRowsLive, WriteOnConfirmLive).pipe(
        Layer.provide(Layer.merge(plans, itemRowsMemory))
      ),
      stub: [CatalogueHistory]
    })
    const staged = ImportStaged.Event.make({
      organizationId,
      fileName: "confirm.csv",
      rows: 1,
      columns: "by heading",
      by
    })
    const confirmed = ImportConfirmed.Event.make({ change: 1, plan: confirmId, by, ...counts })
    const written = ItemsWritten.Event.make({ plan: confirmId, created: 0, updated: 0, skipped: [] })
    const key = `${organizationId}/${confirmId}`
    const completed = Story.saga(CreateItems, key, ItemStatus.Completed({ result: { ...counts, skipped: [] } }))
    // Starting a fresh workflow for events recorded before the binding existed must make no call.
    yield* story(
      Story.given(ref, staged, confirmed, written),
      Story.start(CreateItems, key, { importId, organizationId, confirmId, by }),
      Story.then(ref),
      completed
    )
    const start = [
      Story.given(ref, staged),
      Story.provide(
        CurrentActor,
        Actor.make({ organizationId, memberId: by, name: "Ana", role: "editor", agent: O.none() })
      ),
      Story.when(
        ConfirmImport.Command.make({
          importId,
          planId: confirmId,
          seen: 0,
          planAt: 0,
          shown: "reviewed",
          plan: "reviewed",
          ...counts
        })
      ),
      Story.then(ref, confirmed, written)
    ] as const
    // Story.advance fires workflow timers. Use the durable host threshold so the 10 s and 30 s
    // retries also suspend the workflow instead of blocking the story on an activity sleep.
    const durable = Effect.provideService(DurableClock.InMemoryThreshold, Duration.zero)
    const attempt = Story.call(CatalogueHistory.write, { entry })
    const outage = Story.fail(CatalogueHistory.write, StorageUnavailable.make({ during: "Write" }))
    yield* story(
      ...start,
      ...A.flatMap([10_000, 30_000, 90_000, 270_000, 300_000, 300_000, 300_000], (wait) => [
        attempt,
        outage,
        Story.advance(wait)
      ]),
      attempt,
      Story.succeed(CatalogueHistory.write, O.some({ commit: "1234567890123456789012345678901234567890" })),
      Story.advance("2 hours"),
      completed
    ).pipe(durable)
    yield* story(
      ...start,
      attempt,
      outage,
      Story.advance(10_000),
      attempt,
      Story.succeed(CatalogueHistory.write, O.none()),
      Story.advance("2 hours"),
      completed
    ).pipe(durable)
  })
)

it.effect(
  "writes each remaining ready item once when another import stored one of them first",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
    const memory = InMemory.make({ manual: true })
    const planStore = Layer.provideMerge(
      CreateItemsModel.layer(Layer.mergeAll(CreateItemsLive, ItemRowsLive, WriteOnConfirmLive)).pipe(
        Layer.provide(memory.layer)
      ),
      Layer.merge(ConfirmPlanStoreMemory, itemRowsMemory)
    )
    const model = yield* Layer.build(planStore).pipe(Effect.orDie)
    const imports = Context.get(model, Import)
    const items = Context.get(model, Item)
    const sagas = Context.get(model, CreateItems)
    const plans = Context.get(model, ConfirmPlanStore)
    const importId = ImportId.make("00000000-0000-4000-8000-000000000018")
    const confirmId = ConfirmId.make("00000000-0000-4000-8000-000000000019")
    const organizationId = "org_prairie"
    const by = "ana"
    const key = `${organizationId}/${confirmId}`
    const ref = Import.ref(importId)
    const plan = confirmPlan({
      draft: importId,
      review: unstocked,
      authors: {}
    })
    yield* plans.stage({
      organizationId,
      plan: StagedConfirmPlan.make({
        commandId: confirmId,
        seen: 0,
        planAt: 0,
        shown: "the plan",
        digest: "the plan",
        plan,
        replacements: []
      })
    })
    yield* imports
      .import(
        ref,
        [
          ImportStaged.Event.make({ organizationId, fileName: "confirm.csv", rows: 4, columns: "by heading", by }),
          ImportConfirmed.Event.make({
            change: 1,
            plan: confirmId,
            by,
            created: 3,
            updated: 0,
            already: 0,
            notImported: 1
          })
        ],
        { commandId: "prepare-test" }
      )
      .pipe(Effect.orDie)
    const ready = yield* A.findFirst(plan.rows, PlannedRow.guards.Ready).pipe(Effect.fromOption, Effect.orDie)
    const fields = yield* ItemFields.FromJson.encodeEffect(ready.item).pipe(Effect.orDie)
    yield* items
      .send(
        CreateItem.Command.make({
          organizationId,
          sku: "AAA-0001",
          fields,
          version: "other-import",
          importId: ImportId.make("00000000-0000-4000-8000-000000000020"),
          confirm: "other-confirm",
          row: ready.rowNumber,
          part: ready.part
        })
      )
      .pipe(
        Effect.provideService(
          CurrentActor,
          Actor.make({ organizationId, memberId: by, name: "Ana", role: "editor", agent: O.none() })
        ),
        Effect.orDie
      )
    const crateRef = Item.ref(`${organizationId}/AAA-0001`)
    const before = yield* items.get(crateRef)
    const input = { importId, organizationId, confirmId, by }
    const first = yield* sagas.start(key, input)
    const tick = memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))
    yield* Effect.repeat(tick, { times: 5 })
    const result = yield* first.status
    const replay = yield* sagas.start(key, input)
    yield* memory.control.drain
    const replayed = yield* replay.status
    const finished = yield* imports.get(ref)
    const crate = yield* items.get(crateRef)
    expect(crate).toEqual(before)
    expect(replayed).toEqual(result)
    expect(result).toMatchObject(
      ItemStatus.Completed({
        result: {
          created: 2,
          updated: 0,
          already: 1,
          notImported: 1,
          skipped: [ItemWriteSkip.make({ row: RowId.make("row-2"), why: "AlreadyThere" })]
        }
      })
    )
    expect(finished).toMatchObject({ confirmedAt: 1, writtenAt: 1, created: 2, inForce: 2, already: 1 })
    expect(crate).toMatchObject({ status: "Stored", organizationId, version: "other-import" })
    const stored = yield* Ref.get(Context.get(model, ItemRowsMemory).ref)
    expect(HashMap.size(stored.rows)).toBe(3)
    expect(A.map(memory.control.commits, ({ aggregate }) => aggregate)).toEqual(["Item", "Item", "Item", "Import"])
  }, Effect.scoped)
)

it.effect(
  "preserves an edit made after confirmation and records the replacement as not imported",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
    const memory = InMemory.make({ manual: true })
    const model = yield* Layer.build(
      CreateItemsModel.layer(Layer.mergeAll(CreateItemsLive, ItemRowsLive, WriteOnConfirmLive)).pipe(
        Layer.provide(memory.layer),
        Layer.provideMerge(Layer.merge(ConfirmPlanStoreMemory, itemRowsMemory))
      )
    ).pipe(Effect.orDie)
    const imports = Context.get(model, Import)
    const items = Context.get(model, Item)
    const plans = Context.get(model, ConfirmPlanStore)
    const sagas = Context.get(model, CreateItems)
    const organizationId = "org_prairie"
    const by = "ana"
    const owner = Actor.make({ organizationId, memberId: by, name: "Ana", role: "editor", agent: O.none() })
    const editor = Actor.make(Struct.assign(owner, { memberId: "dana" }))
    const importId = ImportId.make("00000000-0000-4000-8000-000000000018")
    const otherImport = ImportId.make("00000000-0000-4000-8000-000000000020")
    const confirmId = ConfirmId.make("00000000-0000-4000-8000-000000000019")
    const plan = confirmPlan({
      draft: importId,
      review: reviewForConfirm({ storedItems: confirmStock, out: false }),
      authors: {}
    })
    const replace = yield* A.findFirst(plan.rows, PlannedRow.guards.Update).pipe(Effect.fromOption, Effect.orDie)
    const before = yield* A.findFirst(confirmStock, (item) => item.sku === replace.sku).pipe(
      Effect.fromOption,
      Effect.orDie
    )
    const original = yield* ItemFields.FromJson.encodeEffect(fieldsOf(before)).pipe(Effect.orDie)
    const edited = yield* ItemFields.FromJson.encodeEffect(
      ItemFields.make(Struct.assign(before, { name: "Hex bolt M8 zinc" }))
    ).pipe(Effect.orDie)
    const sku = before.sku
    yield* items
      .send(
        CreateItem.Command.make({
          organizationId,
          sku,
          fields: original,
          version: "reviewed",
          importId: otherImport,
          confirm: "seed",
          row: 1,
          part: 0
        })
      )
      .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
    yield* plans.stage({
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
            row: RowId.make("row-3"),
            itemId: before.id,
            revision: before.revision,
            version: O.some("reviewed")
          })
        ]
      })
    })
    const ref = Import.ref(importId)
    yield* imports
      .import(
        ref,
        [ImportStaged.Event.make({ organizationId, fileName: "confirm.csv", rows: 4, columns: "by heading", by })],
        { commandId: "stage-test" }
      )
      .pipe(Effect.orDie)
    const confirm = ConfirmImport.Command.make({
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
    })
    yield* imports
      .send(confirm, { commandId: confirmId })
      .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
    const anotherPlan = ConfirmId.make("00000000-0000-4000-8000-000000000021")
    const confirmedAgain = yield* imports
      .send(ConfirmImport.Command.make({ ...confirm, planId: anotherPlan, seen: 1, planAt: 1 }), {
        commandId: anotherPlan
      })
      .pipe(Effect.provideService(CurrentActor, owner), Effect.result)
    expect(confirmedAgain).toEqual(Result.fail(NotOpen.make({})))
    const early = yield* imports
      .send(ReopenImport.Command.make({ importId, seen: 1 }))
      .pipe(Effect.provideService(CurrentActor, owner), Effect.result)
    expect(early).toEqual(Result.fail(TakeBackImport.ItemsStillBeingWritten.make({})))
    yield* items
      .send(
        ReplaceItem.Command.make({
          organizationId,
          sku,
          expect: "reviewed",
          fields: edited,
          version: "edited",
          importId: otherImport,
          confirm: "edit"
        })
      )
      .pipe(Effect.provideService(CurrentActor, editor), Effect.orDie)

    const run = sagas.get(`${organizationId}/${confirmId}`)
    const tick = memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))
    yield* Effect.repeat(tick, { times: 5 })
    const result = yield* run.status
    const finished = yield* imports.get(ref)
    const stored = yield* Ref.get(Context.get(model, ItemRowsMemory).ref)
    expect(HashMap.get(stored.rows, `${organizationId}/${sku}`)).toMatchObject(
      O.some({ fields: edited, version: "edited" })
    )
    expect(result).toMatchObject(
      ItemStatus.Completed({
        result: {
          created: 1,
          updated: 0,
          already: 1,
          notImported: 2,
          skipped: [ItemWriteSkip.make({ row: RowId.make("row-3"), why: "ChangedSince" })]
        }
      })
    )
    expect(finished).toMatchObject({ created: 1, updated: 0, already: 1, notImported: 2, replaced: 0, writtenAt: 1 })
    const reopened = yield* imports
      .send(ReopenImport.Command.make({ importId, seen: 1 }))
      .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
    expect(reopened.events).toEqual([ImportReopened.Event.make({ change: 2, by })])
    const takenBack = yield* imports
      .send(TakeBackImport.Command.make({ importId, seen: 2, kept: 0, keptReplaced: 0 }))
      .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
    expect(A.filter(takenBack.events, ImportTakenBack.Event.is)).toEqual([
      ImportTakenBack.Event.make({ change: 3, removed: 1, kept: 0, restored: 0, keptReplaced: 0, by })
    ])
  }, Effect.scoped)
)

// Seventy new items: more than one piece of the saga's 64.
const manyTable = stagedTableOf({
  fileName: "many.csv",
  headings: ["SKU", "Name", "Category", "Unit", "Cost"],
  lines: A.makeBy(70, (index) => ({
    SKU: `BBB-${Str.padStart(4, "0")(`${index + 1}`)}`,
    Name: `Part ${index + 1}`,
    Category: "components",
    Unit: "EA",
    Cost: "1"
  }))
})

const manyImport = ImportId.make("00000000-0000-4000-8000-000000000028")
const manyConfirm = ConfirmId.make("00000000-0000-4000-8000-000000000029")

/** Seventy items confirmed and their writer started, on `rows`: what a test of the writer reads. */
type ManyConfirmed = {
  readonly imports: Context.Service.Shape<typeof Import>
  readonly items: Context.Service.Shape<typeof Item>
  readonly rows: Context.Service.Shape<typeof ItemRowsMemory>
  /** The trouble the writer's own clients are in: none at first. */
  readonly trouble: SagaTrouble
  /** The writer's status, read when it is run. */
  readonly status: Effect.Effect<unknown, StorageUnavailable, Scope.Scope>
  /** The first ready row's item, to make a nudge from. */
  readonly first: ItemFields
}

/**
 * Builds the writer's model on `memory` over `rows`, stages and confirms the seventy items of `manyTable` and starts
 * `CreateItems` for the confirm, which reads the plan from `plans`. Nothing is delivered yet: the caller drains.
 */
const manyConfirmed = Effect.fnUntraced(function* (input: {
  readonly memory: ReturnType<typeof InMemory.make>
  readonly plans: Layer.Layer<ConfirmPlanStore>
  readonly rows: Layer.Layer<ItemRowStore | ItemRowsMemory>
}): Effect.fn.Return<ManyConfirmed, StorageUnavailable, Scope.Scope> {
  const trouble = yield* sagaTrouble()
  const model = yield* Layer.build(
    CreateItemsModel.layer(
      Layer.mergeAll(CreateItemsLive.pipe(Layer.provide(trouble.clients)), ItemRowsLive, WriteOnConfirmLive)
    ).pipe(Layer.provide(input.memory.layer), Layer.provideMerge(Layer.merge(input.plans, input.rows)))
  ).pipe(Effect.orDie)
  const imports = Context.get(model, Import)
  const organizationId = "org_prairie"
  const by = "ana"
  const plan = confirmPlan({
    draft: manyImport,
    review: review({
      formatters: englishReviewFormatters,
      table: manyTable,
      itemsOf: itemsOfRow,
      choices: [],
      createdIds: [],
      suggestions: [],
      decisions: {},
      storedItems: []
    }),
    authors: {}
  })
  const ready = A.filter(plan.rows, PlannedRow.guards.Ready)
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
      plan,
      replacements: []
    })
  })
  yield* imports
    .import(
      Import.ref(manyImport),
      [
        ImportStaged.Event.make({ organizationId, fileName: "many.csv", rows: 70, columns: "by heading", by }),
        ImportConfirmed.Event.make({
          change: 1,
          plan: manyConfirm,
          by,
          created: 70,
          updated: 0,
          already: 0,
          notImported: 0
        })
      ],
      { commandId: "prepare-many" }
    )
    .pipe(Effect.orDie)
  const run = yield* Context.get(model, CreateItems).start(`${organizationId}/${manyConfirm}`, {
    importId: manyImport,
    organizationId,
    confirmId: manyConfirm,
    by
  })
  return {
    imports,
    items: Context.get(model, Item),
    rows: Context.get(model, ItemRowsMemory),
    trouble,
    status: run.status,
    first: first.item
  }
})

it.effect(
  "writes a piece's items side by side and waits for their stored rows once a piece, not once an item",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
    const memory = InMemory.make({ manual: true })
    // How many commits each write of `ItemRows` finds already made.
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
              yield* Ref.update(commitsAtWrite, A.append(memory.control.commits.length))
              yield* inner.write(writes, organizationId)
            })
          )
        })
      ),
      Layer.effect(ItemRowStore),
      Layer.provideMerge(itemRowsMemory)
    )
    const many = yield* manyConfirmed({ memory, plans: ConfirmPlanStoreMemory, rows: countedRows })
    // Each round delivers what was sent to `ItemRows` and lets the waits look again.
    const round = memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))
    yield* Effect.repeat(round, { times: 6 })
    const status = yield* many.status
    expect(status).toMatchObject(
      ItemStatus.Completed({ result: { created: 70, updated: 0, already: 0, notImported: 0, skipped: [] } })
    )
    const stored = yield* Ref.get(many.rows.ref)
    expect(HashMap.size(stored.rows)).toBe(70)
    const written = yield* many.imports.get(Import.ref(manyImport))
    expect(written).toMatchObject({ writtenAt: 1, created: 70 })
    // The first row is written once the whole first piece is sent: an item does not wait for the one before it.
    const seen = yield* Ref.get(commitsAtWrite)
    expect(seen).toHaveLength(70)
    expect(A.head(seen)).toEqual(O.some(64))
  }, Effect.scoped)
)

it.effect(
  "an import is not marked written before ItemRows has the rows of the items written",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
    const memory = InMemory.make({ manual: true })
    const held = yield* heldItemRows()
    yield* held.hold
    const many = yield* manyConfirmed({ memory, plans: ConfirmPlanStoreMemory, rows: held.layer })
    const owner = Actor.make({
      organizationId: "org_prairie",
      memberId: "ana",
      name: "Ana",
      role: "editor",
      agent: O.none()
    })
    // Six rounds of a tenth of a second: far inside the writer's minute of patience for a piece's rows.
    const round = memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))
    yield* Effect.repeat(round, { times: 6 })
    // Every item of the first piece is stored, but `ItemRows` has none of their rows: the writer still waits.
    const waiting = yield* many.imports.get(Import.ref(manyImport))
    expect(waiting).toMatchObject({ confirmedAt: 1, writtenAt: 0 })
    const early = yield* many.imports
      .send(ReopenImport.Command.make({ importId: manyImport, seen: 1 }))
      .pipe(Effect.provideService(CurrentActor, owner), Effect.result)
    expect(early).toEqual(Result.fail(TakeBackImport.ItemsStillBeingWritten.make({})))
    // `ItemRows` let through: the organization's next item event hands it the refused batch again.
    yield* held.letThrough
    const nudge = yield* nudgeOf({ organizationId: "org_prairie", item: many.first })
    yield* many.items.send(nudge).pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
    yield* Effect.repeat(round, { times: 6 })
    const written = yield* many.imports.get(Import.ref(manyImport))
    expect(written).toMatchObject({ writtenAt: 1, created: 70 })
    const stored = yield* Ref.get(many.rows.ref)
    expect(HashMap.size(stored.rows)).toBe(71)
  }, Effect.scoped)
)

/** The confirm plans of `ConfirmPlanStoreMemory`, whose reads are refused while `away` says the store is away. */
const plansAway = (away: Ref.Ref<boolean>): Layer.Layer<ConfirmPlanStore> =>
  ConfirmPlanStore.pipe(
    Effect.service,
    Effect.map((inner) => {
      const get: Context.Service.Shape<typeof ConfirmPlanStore>["get"] = (key) =>
        away.pipe(
          Ref.get,
          Effect.flatMap((out) => (out ? Effect.fail(StorageUnavailable.make({ during: "Read" })) : inner.get(key)))
        )
      return ConfirmPlanStore.of({ ...inner, get })
    }),
    Layer.effect(ConfirmPlanStore),
    Layer.provide(ConfirmPlanStoreMemory)
  )

it.effect(
  "a confirm whose plan could not be read for twenty minutes is written once the store is back",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
    const clock = yield* Clock.Clock
    const memory = InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() })
    const away = yield* Ref.make(true)
    const many = yield* manyConfirmed({ memory, plans: plansAway(away), rows: itemRowsMemory })
    const moment = Effect.yieldNow
    yield* memory.control.drain.pipe(Effect.andThen(moment), Effect.forever, Effect.forkScoped)
    yield* Effect.repeat(TestClock.adjust("5 seconds").pipe(Effect.andThen(moment)), { times: 240 })
    const waiting = yield* many.imports.get(Import.ref(manyImport))
    expect(waiting).toMatchObject({ confirmedAt: 1, writtenAt: 0 })
    expect(memory.control.deaths).toEqual([])
    yield* Ref.set(away, false)
    const written = yield* many.imports.get(Import.ref(manyImport)).pipe(
      Effect.tap(() => TestClock.adjust("1 second").pipe(Effect.andThen(moment))),
      Effect.repeat({ until: (state) => P.hasProperty(state, "writtenAt") && state.writtenAt === 1, times: 300 })
    )
    expect(written).toMatchObject({ writtenAt: 1, created: 70 })
  }, Effect.scoped)
)

it.effect(
  "a piece whose rows ItemRows held for twenty minutes is tried until they are there, and the import is marked written",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
    const clock = yield* Clock.Clock
    const memory = InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() })
    const held = yield* heldItemRows()
    yield* held.hold
    const many = yield* manyConfirmed({ memory, plans: ConfirmPlanStoreMemory, rows: held.layer })
    const owner = Actor.make({
      organizationId: "org_prairie",
      memberId: "ana",
      name: "Ana",
      role: "editor",
      agent: O.none()
    })
    // The retry's 10 s wait is a sleep inside an activity, which `drain` waits out: it drains on its own fiber while
    // this one moves the clock, each step yielding to the drain.
    const moment = Effect.yieldNow
    yield* memory.control.drain.pipe(Effect.andThen(moment), Effect.forever, Effect.forkScoped)
    // Each try of the first piece waits its minute for the rows, and `stepSchedule` tries it again. A
    // schedule that ended would fail the run here, and the import would never be marked written.
    yield* Effect.repeat(TestClock.adjust("5 seconds").pipe(Effect.andThen(moment)), { times: 240 })
    const waiting = yield* many.imports.get(Import.ref(manyImport))
    expect(waiting).toMatchObject({ confirmedAt: 1, writtenAt: 0 })
    expect(memory.control.deaths).toEqual([])
    // `ItemRows` let through: the organization's next item event hands it the batch, and the next try finds the rows.
    yield* held.letThrough
    const nudge = yield* nudgeOf({ organizationId: "org_prairie", item: many.first })
    yield* many.items.send(nudge).pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
    const written = yield* many.imports.get(Import.ref(manyImport)).pipe(
      Effect.tap(() => TestClock.adjust("2 seconds").pipe(Effect.andThen(moment))),
      Effect.repeat({ until: (state) => P.hasProperty(state, "writtenAt") && state.writtenAt === 1, times: 300 })
    )
    expect(written).toMatchObject({ writtenAt: 1, created: 70 })
    const status = yield* many.status
    expect(status).toMatchObject(
      ItemStatus.Completed({ result: { created: 70, updated: 0, already: 0, notImported: 0, skipped: [] } })
    )
  }, Effect.scoped)
)

describe("CreateItems, when an object it needs cannot be reached", () => {
  it.effect.each([
    { trouble: "ItemsDown", what: "the items die with a bare error" },
    { trouble: "ImportDown", what: "the import's read dies with a bare error" }
  ] as const)(
    "$what for twenty minutes: the confirm is written once they answer",
    Effect.fnUntraced(function* ({ trouble }): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const clock = yield* Clock.Clock
      const memory = InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() })
      const many = yield* manyConfirmed({ memory, plans: ConfirmPlanStoreMemory, rows: itemRowsMemory })
      yield* many.trouble.set(trouble)
      const moment = Effect.yieldNow
      yield* memory.control.drain.pipe(Effect.andThen(moment), Effect.forever, Effect.forkScoped)
      yield* Effect.repeat(TestClock.adjust("5 seconds").pipe(Effect.andThen(moment)), { times: 240 })
      const waiting = yield* many.imports.get(Import.ref(manyImport))
      expect(waiting).toMatchObject({ confirmedAt: 1, writtenAt: 0 })
      expect(memory.control.deaths).toEqual([])
      yield* many.trouble.set("None")
      const written = yield* many.imports.get(Import.ref(manyImport)).pipe(
        Effect.tap(() => TestClock.adjust("2 seconds").pipe(Effect.andThen(moment))),
        Effect.repeat({ until: (state) => P.hasProperty(state, "writtenAt") && state.writtenAt === 1, times: 300 })
      )
      expect(written).toMatchObject({ writtenAt: 1, created: 70 })
    }, Effect.scoped)
  )

  it.effect(
    "a confirm whose organization departs ends quietly, and is not a run that died",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const clock = yield* Clock.Clock
      const memory = InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() })
      const many = yield* manyConfirmed({ memory, plans: ConfirmPlanStoreMemory, rows: itemRowsMemory })
      yield* many.trouble.set("ItemsDown")
      const moment = Effect.yieldNow
      yield* memory.control.drain.pipe(Effect.andThen(moment), Effect.forever, Effect.forkScoped)
      yield* Effect.repeat(TestClock.adjust("5 seconds").pipe(Effect.andThen(moment)), { times: 12 })
      yield* many.trouble.set("Departed")
      yield* Effect.repeat(TestClock.adjust("5 seconds").pipe(Effect.andThen(moment)), { times: 60 })
      const status = yield* many.status
      expect(status).toEqual(
        ItemStatus.Completed({ result: { created: 0, updated: 0, already: 0, notImported: 0, skipped: [] } })
      )
      expect(memory.control.deaths).toEqual([])
    }, Effect.scoped)
  )
})

layer(Layer.merge(catalogOverTwin, SecureRandom.layerWebCrypto))("the memory confirm write", (it) => {
  it.effect(
    "pairs each supplied item id with the item from the corresponding ready row",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof stage>> | StorageUnavailable,
      Exclude<Effect.Services<ReturnType<typeof stage>>, KernelCurrentActor> | ImportStore
    > {
      const staged = yield* stage(confirmTable).pipe(as(marcus))
      const store = yield* ImportStore
      const itemIds = [
        ItemId.make("00000000-0000-4000-8000-000000000091"),
        ItemId.make("00000000-0000-4000-8000-000000000092"),
        ItemId.make("00000000-0000-4000-8000-000000000093")
      ]
      const plan = confirmPlan({ draft: staged.id, review: unstocked, authors: {} })
      const audit = Activity.make({
        id: ActivityId.make("00000000-0000-4000-8000-000000000095"),
        organizationId: marcus.organizationId,
        actorId: marcus.id,
        actorName: marcus.name,
        action: "Imported items",
        detail: "Created 3 items from confirm.csv",
        agent: O.none(),
        createdAt: DateTime.makeUnsafe("2026-01-01T00:00:00Z")
      })
      yield* store.commit(
        ConfirmWrite.make({
          line: "WithTheWrite",
          finishedLate: O.none(),
          stamp: O.some(stampFor(English.words.tag)),
          draft: staged.id,
          fileName: confirmTable.fileName,
          confirm: ConfirmId.make("00000000-0000-4000-8000-000000000094"),
          expected: staged.revision,
          plan,
          itemIds,
          read: noItemsRead,
          audit
        })
      )
      const stored = yield* storedOfActor().pipe(as(marcus))
      expect(A.map(stored, (item) => [item.sku, item.id])).toEqual([
        ["AAA-0001", itemIds[0]],
        ["AAA-0002", itemIds[1]],
        ["AAA-0003", itemIds[2]]
      ])
    })
  )

  it.effect(
    "a confirm finished late reads as late in the history and leaves a line of its own in Activity",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof stage>> | StorageUnavailable,
      Exclude<Effect.Services<ReturnType<typeof stage>>, KernelCurrentActor> | CatalogMemoryRef | ImportStore
    > {
      const staged = yield* stage(confirmTable).pipe(as(marcus))
      const store = yield* ImportStore
      const press = Activity.make({
        id: ActivityId.make("00000000-0000-4000-8000-000000000096"),
        organizationId: marcus.organizationId,
        actorId: marcus.id,
        actorName: marcus.name,
        action: "ImportedItems",
        detail: "",
        agent: O.none(),
        createdAt: DateTime.makeUnsafe("2026-01-01T00:00:00Z")
      })
      const late = Activity.make(
        Struct.assign(press, {
          id: ActivityId.make("00000000-0000-4000-8000-000000000097"),
          action: "FinishedACutOffImport",
          createdAt: DateTime.makeUnsafe("2026-01-01T00:05:00Z")
        })
      )
      yield* store.commit(
        ConfirmWrite.make({
          line: "ByTheModel",
          finishedLate: O.some(late),
          stamp: O.some(stampFor(English.words.tag)),
          draft: staged.id,
          fileName: confirmTable.fileName,
          confirm: ConfirmId.make("00000000-0000-4000-8000-000000000098"),
          expected: staged.revision,
          plan: ConfirmPlan.make({ draft: staged.id, rows: [] }),
          itemIds: [],
          read: noItemsRead,
          audit: press
        })
      )
      const history = yield* store.history(staged.id, marcus.organizationId)
      expect(A.map(A.filter(history, ImportEvent.guards.Confirmed), (event) => event.finishedLate)).toEqual([true])
      const memory = yield* CatalogMemoryRef
      const { activity } = yield* Ref.get(memory)
      // The model took the press and keeps its line, so the late one is the only line written here.
      expect(A.filter(activity, (line) => line.id === press.id || line.id === late.id)).toEqual([
        Activity.make(Struct.assign(late, { detail: `Created 0 items from ${confirmTable.fileName}` }))
      ])
    })
  )
})
