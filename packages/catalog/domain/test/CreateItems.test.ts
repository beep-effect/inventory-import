/**
 * The ready-row workflow on the same item and import aggregates their catalog hosts.
 *
 * @packageDocumentation
 */

import { expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as TestClock from "effect/testing/TestClock"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"

import * as English from "@beep/locale/English"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { stampFor } from "@inventory/catalog-contract/Import/values/CatalogStamp.value"
import { DecisionDelta } from "@inventory/catalog-contract/Import/values/DecisionDelta.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { catalogMemory } from "@inventory/catalog-domain/Catalog.memory"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { StagedReplacement } from "@inventory/catalog-domain/Confirm/values/StagedReplacement.value"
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
import { ConfirmWrite } from "@inventory/catalog-domain/Import/values/ConfirmWrite.value"
import { noItemsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { ItemRowsMemory, itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import { itemsEndpoints } from "@inventory/catalog-domain/Item/Items.handler"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import * as ReplaceItem from "@inventory/catalog-domain/Item/commands/ReplaceItem.command"
import type { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { Activity } from "@inventory/kernel/Activity"
import type { CurrentActor as KernelCurrentActor } from "@inventory/kernel/Actor"
import { ActivityId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { CreateItems, CreateItemsLive } from "../src/Item/CreateItems.saga.ts"
import { ItemRows, ItemRowsLive } from "../src/Item/ItemRows.projection.ts"
import { WriteOnConfirm, WriteOnConfirmLive } from "../src/Item/WriteOnConfirm.policy.ts"
import { confirmStock, confirmTable, reviewForConfirm, unstocked } from "./confirmFixture.ts"
import { as, marcus, stage, stagedTableOf } from "./support.ts"

class CreateItemsModel extends Domain.Model("CreateItemsModel", {
  aggregates: [Import, Item],
  projections: [ItemRows],
  sagas: [CreateItems],
  policies: [WriteOnConfirm]
}) {}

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
    const fields = yield* S.encodeEffect(S.fromJsonString(ItemFields))(ready.item).pipe(Effect.orDie)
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
    expect(result).toMatchObject({
      result: { created: 2, updated: 0, already: 1, notImported: 1, skipped: [{ row: "row-2", why: "AlreadyThere" }] }
    })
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
    const itemText = S.fromJsonString(ItemFields)
    const original = yield* S.encodeEffect(itemText)(fieldsOf(before)).pipe(Effect.orDie)
    const edited = yield* S.encodeEffect(itemText)(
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
    expect(result).toMatchObject({
      result: { created: 1, updated: 0, already: 1, notImported: 2, skipped: [{ row: "row-3", why: "ChangedSince" }] }
    })
    expect(finished).toMatchObject({ created: 1, updated: 0, already: 1, notImported: 2, replaced: 0, writtenAt: 1 })
    const reopened = yield* imports
      .send(ReopenImport.Command.make({ importId, seen: 1 }))
      .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
    expect(reopened.events).toEqual([ImportReopened.Event.make({ change: 2, by })])
    const takenBack = yield* imports
      .send(TakeBackImport.Command.make({ importId, seen: 2, kept: 0, keptReplaced: 0 }))
      .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
    expect(A.filter(takenBack.events, S.is(ImportTakenBack.Event))).toEqual([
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
    const model = yield* Layer.build(
      CreateItemsModel.layer(Layer.mergeAll(CreateItemsLive, ItemRowsLive, WriteOnConfirmLive)).pipe(
        Layer.provide(memory.layer),
        Layer.provideMerge(Layer.merge(ConfirmPlanStoreMemory, countedRows))
      )
    ).pipe(Effect.orDie)
    const imports = Context.get(model, Import)
    const sagas = Context.get(model, CreateItems)
    const plans = Context.get(model, ConfirmPlanStore)
    const importId = ImportId.make("00000000-0000-4000-8000-000000000028")
    const confirmId = ConfirmId.make("00000000-0000-4000-8000-000000000029")
    const organizationId = "org_prairie"
    const by = "ana"
    const plan = confirmPlan({
      draft: importId,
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
    expect(A.filter(plan.rows, PlannedRow.guards.Ready)).toHaveLength(70)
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
        Import.ref(importId),
        [
          ImportStaged.Event.make({ organizationId, fileName: "many.csv", rows: 70, columns: "by heading", by }),
          ImportConfirmed.Event.make({
            change: 1,
            plan: confirmId,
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
    const run = yield* sagas.start(`${organizationId}/${confirmId}`, { importId, organizationId, confirmId, by })
    // Each round delivers what was sent to `ItemRows` and lets the waits look again.
    const round = memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))
    yield* Effect.repeat(round, { times: 6 })
    const status = yield* run.status
    expect(status).toMatchObject({
      result: { created: 70, updated: 0, already: 0, notImported: 0, skipped: [] }
    })
    const stored = yield* Ref.get(Context.get(model, ItemRowsMemory).ref)
    expect(HashMap.size(stored.rows)).toBe(70)
    const written = yield* imports.get(Import.ref(importId))
    expect(written).toMatchObject({ writtenAt: 1, created: 70 })
    // The first row is written once the whole first piece is sent: an item does not wait for the one before it.
    const seen = yield* Ref.get(commitsAtWrite)
    expect(seen).toHaveLength(70)
    expect(A.head(seen)).toEqual(O.some(64))
  }, Effect.scoped)
)

layer(Layer.merge(catalogMemory, SecureRandom.layerWebCrypto))("the memory confirm write", (it) => {
  it.effect(
    "pairs each supplied item id with the item from the corresponding ready row",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Effect.Error<ReturnType<typeof stage>> | StorageUnavailable,
      Exclude<Effect.Services<ReturnType<typeof stage>>, KernelCurrentActor> | Effect.Services<typeof itemsEndpoints>
    > {
      const staged = yield* stage(confirmTable).pipe(as(marcus))
      const store = yield* ImportStore
      const items = yield* itemsEndpoints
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
          stamp: stampFor(English.words.tag),
          draft: staged.id,
          fileName: confirmTable.fileName,
          confirm: ConfirmId.make("00000000-0000-4000-8000-000000000094"),
          expected: staged.revision,
          plan,
          itemIds,
          unsaved: DecisionDelta.make({ set: {}, clear: [] }),
          read: noItemsRead,
          audit
        })
      )
      const stored = yield* items.list().pipe(as(marcus))
      expect(A.map(stored, (item) => [item.sku, item.id])).toEqual([
        ["AAA-0001", itemIds[0]],
        ["AAA-0002", itemIds[1]],
        ["AAA-0003", itemIds[2]]
      ])
    })
  )
})
