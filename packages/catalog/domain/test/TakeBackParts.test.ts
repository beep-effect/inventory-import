/**
 * The list a take-back's walk saves before it touches an item, in parts, on the memory host. One item an import
 * created and then replaced seventy times stands beside five it only created, the store answers four records a page,
 * and the run's journal is kept by the name of each step, as the engine keeps it, so a test can start a run from what
 * an earlier one had saved.
 *
 * The one thing not to break: the list is the same however often the run stopped while it was read, and no item is
 * touched before the last part is saved.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"
import * as Workflow from "effect/workflow/Workflow"
import * as WorkflowEngine from "effect/workflow/WorkflowEngine"

import * as Domain from "@alchemy.run/domain"
import * as InMemory from "@alchemy.run/domain/InMemory"

import { withStatics } from "@beep/schema/SchemaUtils"
import * as Utf8 from "@beep/text/Utf8"

import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowNumber } from "@inventory/catalog-contract/values/RowNumber.value"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportConfirmed from "@inventory/catalog-domain/Import/events/ImportConfirmed.event"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import * as ItemsWritten from "@inventory/catalog-domain/Import/events/ItemsWritten.event"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import type { HeldItemsShape } from "@inventory/catalog-domain/Item/HeldItems.port"
import { HeldItems } from "@inventory/catalog-domain/Item/HeldItems.port"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import { ItemRowsMemory, itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import * as RemoveItem from "@inventory/catalog-domain/Item/commands/RemoveItem.command"
import * as ReplaceItem from "@inventory/catalog-domain/Item/commands/ReplaceItem.command"
import * as RestoreItem from "@inventory/catalog-domain/Item/commands/RestoreItem.command"
import * as ItemCreated from "@inventory/catalog-domain/Item/events/ItemCreated.event"
import * as ItemReplaced from "@inventory/catalog-domain/Item/events/ItemReplaced.event"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { ItemRows, ItemRowsLive } from "../src/Item/ItemRows.projection.ts"
import { TakeBackItems, TakeBackItemsLive } from "../src/Item/TakeBackItems.saga.ts"
import { TakeBackItemsOnTakenBack, TakeBackItemsOnTakenBackLive } from "../src/Item/TakeBackItemsOnTakenBack.policy.ts"
import { TakeBackLine } from "../src/internal/catalogueSteps.ts"
import { confirmStock, reviewForConfirm } from "./confirmFixture.ts"

class PartsModel extends Domain.Model("PartsModel", {
  aggregates: [Import, Item],
  projections: [ItemRows],
  sagas: [TakeBackItems],
  policies: [TakeBackItemsOnTakenBack]
}) {}

const organizationId = "org_prairie"
const by = "ana"
const owner = Actor.make({ organizationId, memberId: by, name: "Ana", role: "editor", agent: O.none() })
const importId = ImportId.make("00000000-0000-4000-8000-000000000261")
const otherImport = ImportId.make("00000000-0000-4000-8000-000000000262")
const walkKey = `takeback:${importId}:2`
const confirmAt = (at: number) => ConfirmId.make(`00000000-0000-4000-8000-0000000004${Str.padStart(2, "0")(`${at}`)}`)
const versionAt = (at: number) => `${confirmAt(at)}/${at + 2}/0`

// The crate is created on row 2 and replaced by each of the next seventy confirms, one row each. Five more items are
// created by the first confirm.
const crate = "CRT-0001"
const replaces = A.range(1, 70)
const created = A.makeBy(5, (at) => ({ sku: `NEW-000${at + 1}`, row: at + 100 }))
const itemOf = (sku: string) => `${organizationId}/${sku}`
const recordAt = ({ sku, at }: { readonly sku: string; readonly at: number }) =>
  `{"sku":"${sku}","name":"Version ${at}"}`

const restoring = (at: number) => ["Restore", crate, versionAt(at), `row-${at + 2}`]
type Placed = { readonly sku: string; readonly row: number }
const removing = ({ sku, row }: Placed) => ["Remove", sku, `${confirmAt(0)}/${row}/0`, `row-${row}`]
/** The list of the import whole: the crate's replaces, latest first, then the created items by SKU. */
const wholeList = [
  ...A.map(A.reverse(replaces), restoring),
  removing({ sku: crate, row: 2 }),
  ...A.map(created, removing)
]

/** What a run saved, each step's value as text by the step's name, in the order they were saved. */
type Journal = R.ReadonlyRecord<string, string>

const JournalPart = TakeBackLine.pipe(
  S.Array,
  S.fromJsonString,
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)
const isStep = P.or(TakeBackLine.guards.Remove, TakeBackLine.guards.Restore)
const isPart = (name: string) => Str.startsWith("TakeBackItems.read")(name)

/** The steps a journal's parts list, in order, each as its kind, SKU, version and row. */
const listedIn = Effect.fnUntraced(function* (
  journal: Journal
): Effect.fn.Return<ReadonlyArray<ReadonlyArray<string>>> {
  const parts = yield* Effect.forEach(
    R.values(R.filter(journal, (_, name) => isPart(name))),
    (text) => JournalPart.decodeEffect(text),
    { concurrency: 1 }
  ).pipe(Effect.orDie)
  return A.map(A.filter(A.flatten(parts), isStep), ({ _tag, sku, after, row }) => [_tag, sku, after, row])
})

/** The engine of `memory`, its steps read from `journal` when they are there and saved to it as text when they end. */
const journaled = (input: { readonly memory: ReturnType<typeof InMemory.make>; readonly journal: Ref.Ref<Journal> }) =>
  WorkflowEngine.WorkflowEngine.pipe(
    Effect.map((engine) => {
      const activityExecute: typeof engine.activityExecute = (activity, attempt) => {
        const text = S.toCodecJson(activity.successSchema).pipe(
          S.fromJsonString,
          withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
        )
        const run = engine.activityExecute(activity, attempt).pipe(
          Effect.tap(
            Match.valueTags({
              Suspended: () => Effect.void,
              Complete: ({ exit }) =>
                Exit.match(exit, {
                  onFailure: () => Effect.void,
                  onSuccess: (result) =>
                    text.encodeEffect(result).pipe(
                      Effect.orDie,
                      Effect.flatMap((value) => Ref.update(input.journal, R.set(activity.name, value)))
                    )
                })
            })
          )
        )
        return input.journal.pipe(
          Ref.get,
          Effect.map(R.get(activity.name)),
          Effect.flatMap(
            O.match({
              onNone: () => run,
              onSome: (saved) =>
                text.decodeEffect(saved).pipe(
                  Effect.orDie,
                  Effect.map((value) => new Workflow.Complete({ exit: Exit.succeed(value) }))
                )
            })
          )
        )
      }
      // The memory engine gives a run itself, so the run is handed this one instead.
      const register: typeof engine.register = (workflow, execute) =>
        engine.register(workflow, (payload, id) =>
          execute(payload, id).pipe(Effect.provideService(WorkflowEngine.WorkflowEngine, journaling))
        )
      const journaling: typeof engine = WorkflowEngine.WorkflowEngine.of({
        ...engine,
        activityExecute,
        register
      })
      return journaling
    }),
    Layer.effect(WorkflowEngine.WorkflowEngine),
    Layer.provideMerge(input.memory.layer)
  )

/** `HeldItems` in memory, answering at most `most` records a page: what each page was asked for and the records read. */
const pagesOf = (input: {
  readonly most: number
  readonly asked: Ref.Ref<ReadonlyArray<number>>
  readonly records: Ref.Ref<ReadonlyArray<string>>
}) =>
  HeldItems.pipe(
    Effect.map((held) => {
      const taking = <Page extends { readonly take: number }>(page: Page) =>
        Ref.update(input.asked, A.append(page.take)).pipe(
          Effect.as(Struct.assign(page, { take: Math.min(page.take, input.most) }))
        )
      const replaced: HeldItemsShape["replaced"] = Effect.fn("HeldItems.replaced")(
        (page: Parameters<HeldItemsShape["replaced"]>[0]) => Effect.flatMap(taking(page), held.replaced)
      )
      const created: HeldItemsShape["created"] = Effect.fn("HeldItems.created")(
        (page: Parameters<HeldItemsShape["created"]>[0]) => Effect.flatMap(taking(page), held.created)
      )
      const putAside: HeldItemsShape["putAside"] = Effect.fn("HeldItems.putAside")(
        (replace: Parameters<HeldItemsShape["putAside"]>[0]) => held.putAside(replace),
        Effect.tap((record) => Ref.update(input.records, A.appendAll(O.toArray(record))))
      )
      return HeldItems.of({ replaced, created, putAside })
    }),
    Layer.effect(HeldItems),
    Layer.provide(HeldItemsMemory)
  )

type Clients = {
  readonly items: Context.Service.Shape<typeof Item>
  readonly settled: Effect.Effect<void>
}
type Ended = {
  readonly status: unknown
  readonly journal: Journal
  /** The version each item is on, by its SKU, once the walk has ended. */
  readonly stored: R.ReadonlyRecord<string, string>
  /** How many records each page of the list was asked for. */
  readonly asked: ReadonlyArray<number>
  /** The records read to be put back, in order. */
  readonly records: ReadonlyArray<string>
}

/**
 * Stores what the import's confirms wrote, does what others do meanwhile, presses Take back and lets the walk run from
 * what `journal` holds.
 */
const walked = Effect.fnUntraced(function* (input: {
  readonly journal: Journal
  readonly most: number
  readonly meanwhile: (clients: Clients) => Effect.Effect<void>
}): Effect.fn.Return<Ended, StorageUnavailable, Scope.Scope> {
  const memory = InMemory.make({ manual: true })
  const journal = yield* Ref.make(input.journal)
  const asked = yield* Ref.make<ReadonlyArray<number>>([])
  const records = yield* Ref.make<ReadonlyArray<string>>([])
  const model = yield* Layer.build(
    PartsModel.layer(Layer.mergeAll(TakeBackItemsLive, ItemRowsLive, TakeBackItemsOnTakenBackLive)).pipe(
      Layer.provide(pagesOf({ most: input.most, asked, records })),
      Layer.provide(journaled({ memory, journal })),
      Layer.provideMerge(itemRowsMemory),
      Layer.provideMerge(ConfirmPlanStoreMemory)
    )
  ).pipe(Effect.orDie)
  const imports = Context.get(model, Import)
  const items = Context.get(model, Item)
  const tick = memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))
  const settled = tick.pipe(Effect.repeat({ times: 5 }), Effect.asVoid)
  const base = confirmPlan({
    draft: importId,
    review: reviewForConfirm({ storedItems: confirmStock, out: false }),
    authors: {}
  })
  const update = yield* A.findFirst(base.rows, PlannedRow.guards.Update).pipe(Effect.fromOption, Effect.orDie)
  const crateRow = (at: number) =>
    PlannedRow.cases.Update.make(
      Struct.assign(update, {
        rowNumber: RowNumber.make(at + 2),
        sku: crate,
        item: ItemFields.make(Struct.assign(update.item, { sku: crate }))
      })
    )
  yield* Effect.forEach(
    [0, ...replaces],
    (at) =>
      Context.get(model, ConfirmPlanStore).stage({
        organizationId,
        plan: StagedConfirmPlan.make({
          commandId: confirmAt(at),
          seen: 0,
          planAt: 0,
          shown: "reviewed",
          digest: "reviewed",
          plan: ConfirmPlan.make({ draft: importId, rows: at === 0 ? [] : [crateRow(at)] }),
          replacements: []
        })
      }),
    { concurrency: 1 }
  )
  const createdOf = ({ sku, row }: Placed) =>
    ItemCreated.Event.make({
      organizationId,
      createdBy: by,
      importId,
      confirm: confirmAt(0),
      row,
      part: 0,
      fields: recordAt({ sku, at: 0 }),
      version: `${confirmAt(0)}/${row}/0`
    })
  const replacedOf = (at: number) =>
    ItemReplaced.Event.make({
      importId,
      confirm: confirmAt(at),
      fields: recordAt({ sku: crate, at }),
      version: versionAt(at),
      was: recordAt({ sku: crate, at: at - 1 }),
      wasVersion: versionAt(at - 1),
      by
    })
  yield* items
    .import(Item.ref(itemOf(crate)), [createdOf({ sku: crate, row: 2 }), ...A.map(replaces, replacedOf)], {
      commandId: "crate"
    })
    .pipe(Effect.orDie)
  yield* Effect.forEach(
    created,
    (made) => items.import(Item.ref(itemOf(made.sku)), [createdOf(made)], { commandId: made.sku }),
    { concurrency: 1 }
  ).pipe(Effect.orDie)
  yield* imports
    .import(
      Import.ref(importId),
      [
        ImportStaged.Event.make({ organizationId, by, rows: 76, fileName: "parts.csv", columns: "by heading" }),
        ImportConfirmed.Event.make({
          change: 1,
          plan: confirmAt(0),
          by,
          created: 6,
          updated: 70,
          already: 0,
          notImported: 0
        }),
        ItemsWritten.Event.make({ plan: confirmAt(0), created: 6, updated: 70, skipped: [] })
      ],
      { commandId: "history" }
    )
    .pipe(Effect.orDie)
  yield* settled
  yield* input.meanwhile({ items, settled })
  yield* imports
    .send(TakeBackImport.Command.make({ importId, seen: 1, kept: 0, keptReplaced: 0 }))
    .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
  yield* Effect.repeat(settled, { times: 4 })
  const { rows } = yield* Ref.get(Context.get(model, ItemRowsMemory).ref)
  const left = rows.pipe(HashMap.values, A.fromIterable)
  return {
    status: yield* Context.get(model, TakeBackItems).get(walkKey).status,
    journal: yield* Ref.get(journal),
    stored: R.fromEntries(A.map(left, ({ item, version }) => [Str.replace(`${organizationId}/`, "")(item), version])),
    asked: yield* Ref.get(asked),
    records: yield* Ref.get(records)
  }
})

const nobody = () => Effect.void
const uninterrupted = walked({ journal: {}, most: 4, meanwhile: nobody })

/** What a run had saved when it stopped after so many parts of the list. */
const stoppedAfter = ({ journal, parts }: { readonly journal: Journal; readonly parts: number }): Journal =>
  R.fromEntries(
    A.take(
      A.filter(R.toEntries(journal), ([name]) => isPart(name)),
      parts
    )
  )

/** Another import replaces an item this one created with a record of its own. */
const replacedByOther = (input: { readonly items: Clients["items"]; readonly sku: string; readonly row: number }) =>
  input.items
    .send(
      ReplaceItem.Command.make({
        organizationId,
        sku: input.sku,
        expect: `${confirmAt(0)}/${input.row}/0`,
        fields: recordAt({ sku: input.sku, at: 99 }),
        version: "other",
        importId: otherImport,
        confirm: "other"
      })
    )
    .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)

/** An item this import created is removed. */
const removed = (input: { readonly items: Clients["items"]; readonly sku: string; readonly row: number }) =>
  input.items
    .send(
      RemoveItem.Command.make({
        organizationId,
        sku: input.sku,
        after: `${confirmAt(0)}/${input.row}/0`,
        importId
      })
    )
    .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)

describe("TakeBackItems, a list longer than one part", () => {
  it.effect(
    "saves every part before it touches an item, and the parts make the list a single read makes, in its order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const run = yield* uninterrupted
      const names = R.keys(run.journal)
      // Seventy replaces and six created items, four a page, then the page that finds none left.
      expect(names).toEqual([
        "TakeBackItems.read",
        ...A.map(A.range(1, 20), (at) => `TakeBackItems.readPart/${at}`),
        "TakeBackItems.items/0",
        "TakeBackItems.items/1",
        "TakeBackItems.finished"
      ])
      const list = yield* listedIn(run.journal)
      expect(list).toEqual(wholeList)
      // The crate's own steps fall in every part and in both pieces, and it still goes back a version at a time, each
      // time on the record that very replace put aside.
      expect(run.records).toEqual(A.map(A.reverse(replaces), (at) => recordAt({ sku: crate, at: at - 1 })))
      expect(run.status).toMatchObject({ result: { removed: 6, restored: 70, kept: 0, keptReplaced: 0 } })
      expect(run.stored).toEqual({})
    }, Effect.scoped)
  )

  it.effect.each([
    { parts: 1, where: "after its first part" },
    { parts: 18, where: "between the last replace and the first created item" },
    { parts: 19, where: "between two parts of the created items" }
  ])(
    "a run stopped $where lists the same, though others changed and removed items meanwhile",
    Effect.fnUntraced(function* ({ parts }): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const whole = yield* uninterrupted
      const saved = stoppedAfter({ journal: whole.journal, parts })
      expect(R.size(saved)).toBe(parts)
      const run = yield* walked({
        journal: saved,
        most: 4,
        meanwhile: Effect.fnUntraced(function* ({ items, settled }): Effect.fn.Return<void> {
          yield* replacedByOther({ items, sku: "NEW-0002", row: 101 })
          yield* replacedByOther({ items, sku: "NEW-0005", row: 104 })
          // The last item the second part of the created items saves.
          if (parts === 19) yield* removed({ items, sku: "NEW-0003", row: 102 })
          yield* settled
        })
      })
      const list = yield* listedIn(run.journal)
      expect(list).toEqual(wholeList)
      // What others changed is kept, and what is gone is not counted as removed by the walk.
      const kept = parts === 19 ? 3 : 2
      expect(run.status).toMatchObject({ result: { removed: 6 - kept, restored: 70, kept, keptReplaced: 0 } })
      expect(run.stored).toEqual({ "NEW-0002": "other", "NEW-0005": "other" })
    }, Effect.scoped)
  )

  it.effect(
    "a part fits in the one value the run's store takes, with every text at its longest",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable | S.SchemaError, Scope.Scope> {
      const run = yield* walked({ journal: {}, most: Number.MAX_SAFE_INTEGER, meanwhile: nobody })
      const take = yield* Effect.fromOption(A.head(run.asked)).pipe(Effect.orDie)
      expect(A.dedupe(run.asked)).toEqual([take])
      // The most one character takes in JSON is six bytes, for one that is escaped.
      const text = (length: number) => Str.repeat("\\u0001", length)
      const longest = yield* JournalPart.decodeEffect(
        `[{"_tag":"Restore","item":"${text(129)}","sku":"${text(64)}","after":"${text(64)}","version":"${text(64)}","row":"${text(64)}","named":true}]`
      )
      const size = yield* JournalPart.encodeEffect(longest).pipe(Effect.map(Utf8.byteLength))
      expect(size * take).toBeLessThan(8 * 1024 * 1024)
    }, Effect.scoped)
  )
})

// The list a run saved whole before there were parts: no place at its end, and each record it puts back beside it.
const oldList = `[${A.join(
  [
    ...A.map(
      A.reverse(replaces),
      (at) =>
        `{"_tag":"Restore","item":"${itemOf(crate)}","sku":"${crate}","after":"${versionAt(at)}","fields":"{\\"sku\\":\\"${crate}\\",\\"name\\":\\"Version ${at - 1}\\"}","version":"${versionAt(at - 1)}","row":"row-${at + 2}"}`
    ),
    ...A.map(
      [{ sku: crate, row: 2 }, ...created],
      ({ sku, row }) =>
        `{"_tag":"Remove","item":"${itemOf(sku)}","sku":"${sku}","after":"${confirmAt(0)}/${row}/0","row":"row-${row}"}`
    )
  ],
  ","
)}]`

/** The restores of the crate from its latest version down to `to`, sent as a run sent them before there were parts. */
const sentBefore = (input: { readonly items: Clients["items"]; readonly to: number }) =>
  Effect.forEach(
    A.reverse(A.filter(replaces, (at) => at >= input.to)),
    (at) =>
      input.items.send(
        RestoreItem.Command.make({
          organizationId,
          sku: crate,
          after: versionAt(at),
          fields: recordAt({ sku: crate, at: at - 1 }),
          version: versionAt(at - 1),
          importId
        }),
        { commandId: `takeback:${importId}:2:${itemOf(crate)}:${versionAt(at)}` }
      ),
    { concurrency: 1, discard: true }
  ).pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)

describe("TakeBackItems, a run that saved its list whole before there were parts", () => {
  it.effect(
    "goes on from that list and reads nothing again, and what it had sent of a piece is not sent twice",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const run = yield* walked({
        journal: { "TakeBackItems.read": oldList },
        most: 4,
        meanwhile: ({ items, settled }) => Effect.andThen(sentBefore({ items, to: 41 }), settled)
      })
      expect(run.asked).toEqual([])
      expect(R.keys(run.journal)).toEqual([
        "TakeBackItems.read",
        "TakeBackItems.items/0",
        "TakeBackItems.items/1",
        "TakeBackItems.finished"
      ])
      // The thirty restores sent before answer as they did: restored, never kept.
      expect(run.status).toMatchObject({ result: { removed: 6, restored: 70, kept: 0, keptReplaced: 0 } })
      expect(run.stored).toEqual({})
    }, Effect.scoped)
  )

  it.effect(
    "stopped after its first piece, it keeps that piece's result and walks the second",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, StorageUnavailable, Scope.Scope> {
      const firstPiece = `[${A.join(
        A.makeBy(64, () => `{"_tag":"Restored"}`),
        ","
      )}]`
      const run = yield* walked({
        journal: { "TakeBackItems.read": oldList, "TakeBackItems.items/0": firstPiece },
        most: 4,
        meanwhile: ({ items, settled }) => Effect.andThen(sentBefore({ items, to: 7 }), settled)
      })
      expect(R.keys(run.journal)).toEqual([
        "TakeBackItems.read",
        "TakeBackItems.items/0",
        "TakeBackItems.items/1",
        "TakeBackItems.finished"
      ])
      expect(run.status).toMatchObject({ result: { removed: 6, restored: 70, kept: 0, keptReplaced: 0 } })
      expect(run.stored).toEqual({})
    }, Effect.scoped)
  )
})
