/**
 * protocol-replay: the thin driver of trial 1. It reads the traces Quint writes of `model/confirmWalk.qnt`
 * (`quint run --mbt --out-itf`), plays each action on the catalog's real model hosted on the memory host (the
 * registered sagas `CreateItems` and `TakeBackItems` and the policies that start them), and after each step compares
 * what is stored with the model's state.
 *
 * One action is one call: `press` sends the confirm with the confirm's id as its command id; `settle` drains the host
 * with `ItemRows` held back at its port (a write is refused as storage unavailable, and the host keeps the batch);
 * `project` lets `ItemRows` through and drains, after an edit of an item no import of the model wrote, since the host
 * gives a refused batch again only when the next event reaches its key; `edit` replaces a stored item on its version;
 * `takeBack` sends the take-back; `retryWriter` and `retryWalk` start the same saga again under a fresh key, a run
 * executed again from the top.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as Match from "effect/Match"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Ref from "effect/Ref"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import * as InMemory from "@alchemy.run/domain/InMemory"
import type * as Saga from "@alchemy.run/domain/Saga"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"
import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Catalog, CatalogHandlers } from "@inventory/catalog-domain/Catalog.model"
import { confirmPlan } from "@inventory/catalog-domain/Confirm/Confirm.rules"
import { ConfirmPlanStoreMemory } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.memory"
import { ConfirmPlanStore } from "@inventory/catalog-domain/Confirm/ConfirmPlanStore.port"
import { StagedConfirmPlan } from "@inventory/catalog-domain/Confirm/values/StagedConfirmPlan.value"
import { draftRowsMemory } from "@inventory/catalog-domain/Draft/DraftStore.memory"
import { importResultsMemory } from "@inventory/catalog-domain/Draft/ImportResultStore.memory"
import { Import } from "@inventory/catalog-domain/Import/Import.aggregate"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import * as ConfirmImport from "@inventory/catalog-domain/Import/commands/ConfirmImport.command"
import * as TakeBackImport from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"
import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
import { HeldItemsMemory } from "@inventory/catalog-domain/Item/HeldItems.memory"
import { Item } from "@inventory/catalog-domain/Item/Item.aggregate"
import * as ItemState from "@inventory/catalog-domain/Item/Item.state"
import { ItemRowsMemory, itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import * as ReplaceItem from "@inventory/catalog-domain/Item/commands/ReplaceItem.command"
import type { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { columnLetter } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"
import type { PlannedReady } from "@inventory/catalog-domain/values/PlannedRow.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noVerdict } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import type { Expected, TraceFile } from "./Trace.schema.ts"

// ---- the traces ------------------------------------------------------------------------------------------------

/** One step to replay: its place in the trace, the action, the item it picked, and the model's state after it. */
export interface Step {
  readonly index: number
  readonly action: string
  readonly picked: O.Option<string>
  readonly expected: Expected
}

/** The steps of a trace, read from its states (the first is the model's initial state). */
export const stepsOf = (trace: TraceFile): ReadonlyArray<Step> =>
  A.map(trace.states, (state, index) => ({
    index,
    action: state["mbt::actionTaken"],
    picked: state["mbt::nondetPicks"].i.tag === "Some" ? O.some(String(state["mbt::nondetPicks"].i.value)) : O.none(),
    expected: state["asCoded::confirmWalk::s"]
  }))

// ---- the real model ------------------------------------------------------------------------------------------

/** A failure a run of the driver cannot meet unless the code broke, made a defect that says what broke. */
const broken =
  (message: string) =>
  <A, E, R>(self: Effect.Effect<A, E, R>): Effect.Effect<A, never, R> =>
    self.pipe(Effect.catch(() => Effect.die(Invariant.make({ message }))))

const organizationId = "org_replay"
const by = "ana"
const owner = Actor.make({ organizationId, memberId: by, name: "Ana", role: "editor", agent: O.none() })
const editor = Actor.make(Struct.assign(owner, { memberId: "dana", name: "Dana" }))
const importId = ImportId.make("00000000-0000-4000-8000-000000000901")
const confirmId = ConfirmId.make("00000000-0000-4000-8000-000000000902")
const otherImport = ImportId.make("00000000-0000-4000-8000-000000000903")
const nudgeSku = "ZZZ-0001"

/** The model's items, each with the SKU the file gives it. */
const names = [
  ["a", "AAA-0001"],
  ["b", "AAA-0002"]
] as const

const headings = ["SKU", "Name", "Category", "Unit", "Cost"] as const
const lines: ReadonlyArray<Record<(typeof headings)[number], string>> = [
  { SKU: "AAA-0001", Name: "Crate", Category: "packaging", Unit: "EA", Cost: "2" },
  { SKU: "AAA-0002", Name: "Bolt", Category: "components", Unit: "EA", Cost: "1" }
]
const table = StagedTable.make({
  fileName: "replay.csv",
  kind: "Csv",
  sheet: O.none(),
  headerRowNumber: 1,
  columns: A.map(headings, (label, index) => StagedColumn.make({ index, letter: columnLetter(index), label })),
  notes: [],
  rows: A.map(lines, (line, index) => ({
    rowNumber: index + 2,
    cells: A.map(headings, (heading) => StagedCell.make({ text: line[heading], shown: O.none() }))
  }))
})
const plan = confirmPlan({
  draft: importId,
  review: review({
    formatters: englishReviewFormatters,
    table,
    itemsOf: itemsOfRow,
    choices: [],
    createdIds: [],
    suggestions: [],
    decisions: {},
    storedItems: []
  }),
  authors: {}
})
const readyRows = A.filter(plan.rows, PlannedRow.guards.Ready)
const itemText = S.fromJsonString(ItemFields)

/** A planned row's record with a new name and, for the nudge item, its own SKU. */
const fieldsOf = Effect.fn("ProtocolReplay.fieldsOf")(function* (change: {
  readonly row: PlannedReady
  readonly name: string
  readonly sku: string
}): Effect.fn.Return<string, S.SchemaError> {
  return yield* S.encodeEffect(itemText)(
    ItemFields.make(Struct.assign(change.row.item, { name: change.name, sku: change.sku }))
  )
}, broken("A planned row's record does not encode"))

/** A saga's client: started under a key, read by its key. */
type Client = Saga.Client<string, unknown, unknown, unknown>

/** `CreateItems`' client, under the key the library gives it. */
export interface WriterClient {
  readonly start: Client["start"]
  readonly get: Client["get"]
}
const writerKey = "alchemy/Domain/Saga/CreateItems"

/** `TakeBackItems`' client, under the key the library gives it. */
export interface WalkerClient {
  readonly start: Client["start"]
  readonly get: Client["get"]
}
const walkerKey = "alchemy/Domain/Saga/TakeBackItems"

/** The client the library keeps under a saga's key, read from the built model. */
const writerOf = (found: WriterClient): WriterClient => found
const walkerOf = (found: WalkerClient): WalkerClient => found

/** The real model as the driver uses it: its clients, the gate at `ItemRows` and the host's drain. */
interface Hosted {
  readonly imports: Context.Service.Shape<typeof Import>
  readonly items: Context.Service.Shape<typeof Item>
  readonly rows: Context.Service.Shape<typeof ItemRowsMemory>
  readonly writer: WriterClient
  readonly walker: WalkerClient
  readonly open: Ref.Ref<boolean>
  readonly drain: Effect.Effect<void>
}

/** Whom the model asks about: a member's id and organization. */
type Asked = Parameters<SessionLookupShape["memberNow"]>[0]

/**
 * The member record the model asks: whoever the driver names acts, so each member asked about is still in, as a viewer
 * (only the guarded read asks, and it reads membership, not role), and no verdict is given.
 */
const stillIn = Layer.sync(SessionLookup, () => {
  const verdictOf: SessionLookupShape["verdictOf"] = noVerdict
  const memberNow: SessionLookupShape["memberNow"] = Effect.fn("ProtocolReplay.memberNow")(function* (
    asked: Asked
  ): Effect.fn.Return<O.Option<Member>> {
    const driver = Member.make({
      id: asked.id,
      organizationId: asked.organizationId,
      name: "Driver",
      role: "viewer",
      organizationName: "Driver's"
    })
    return yield* Effect.succeedSome(driver)
  })
  return SessionLookup.of({ verdictOf, memberNow })
})

/** A fresh real model on the memory host, with `ItemRows` held behind a gate, the import staged, the nudge item stored. */
const fresh = Effect.fn("ProtocolReplay.fresh")(function* (): Effect.fn.Return<
  Hosted,
  StorageUnavailable,
  Scope.Scope
> {
  const memory = yield* Effect.clockWith((clock) =>
    Effect.succeed(InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() }))
  )
  const open = yield* Ref.make(true)
  const gatedRows = ItemRowStore.pipe(
    Effect.service,
    Effect.map((inner) => {
      const write: Context.Service.Shape<typeof ItemRowStore>["write"] = dual(
        2,
        Effect.fn("ItemRowStore.write")(function* (
          writes: ReadonlyArray<ItemRowWrite>,
          organization: string
        ): Effect.fn.Return<void, StorageUnavailable> {
          const letThrough = yield* Ref.get(open)
          if (!letThrough) return yield* StorageUnavailable.make({ during: "Write" })
          yield* inner.write(writes, organization)
        })
      )
      return ItemRowStore.of({ ...inner, write })
    }),
    Layer.effect(ItemRowStore),
    Layer.provideMerge(itemRowsMemory)
  )
  const model = yield* Layer.build(
    Catalog.layer(CatalogHandlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(stillIn),
      Layer.provideMerge(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
      Layer.provideMerge(Layer.provideMerge(HeldItemsMemory, gatedRows)),
      Layer.provide(draftRowsMemory)
    )
  ).pipe(broken("The catalog's model did not build on the memory host"))
  const hosted: Hosted = {
    imports: Context.get(model, Import),
    items: Context.get(model, Item),
    rows: Context.get(model, ItemRowsMemory),
    writer: writerOf(model.mapUnsafe.get(writerKey)),
    walker: walkerOf(model.mapUnsafe.get(walkerKey)),
    open,
    drain: Effect.repeat(memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis"))), { times: 4 })
  }
  yield* Context.get(model, ConfirmPlanStore).stage({
    organizationId,
    plan: StagedConfirmPlan.make({
      commandId: confirmId,
      seen: 0,
      planAt: 0,
      shown: "reviewed",
      digest: "reviewed",
      plan,
      replacements: []
    })
  })
  yield* hosted.imports
    .import(
      Import.ref(importId),
      [ImportStaged.Event.make({ organizationId, fileName: table.fileName, rows: 2, columns: "by heading", by })],
      { commandId: "stage-replay" }
    )
    .pipe(broken("The import was not staged"))
  // The nudge item: of the same organization, written by no import of the model, its row stored with the gate open.
  const first = yield* Effect.fromOption(A.head(readyRows)).pipe(broken("The plan has no ready row"))
  const nudgeFields = yield* fieldsOf({ row: first, name: "Nudge 0", sku: nudgeSku })
  yield* hosted.items
    .send(
      CreateItem.Command.make({
        organizationId,
        sku: nudgeSku,
        fields: nudgeFields,
        version: "nudge-0",
        importId: otherImport,
        confirm: "nudge",
        row: 1,
        part: 0
      })
    )
    .pipe(Effect.provideService(CurrentActor, owner), broken("The nudge item refused a write"))
  yield* hosted.drain
  yield* Ref.set(open, false)
  return hosted
})

/** What is stored, read as the model names it. */
export interface Stored {
  readonly phase: string
  readonly item: Readonly<Record<string, string>>
  readonly rows: Readonly<Record<string, boolean>>
}

/** The import's phase as the model names it. */
const phaseOf = (life: ImportState.State): string =>
  ImportState.guards.TakenBack(life)
    ? life.walkedAt === life.tookBackAt
      ? "Walked"
      : "TakenBack"
    : ImportState.guards.Imported(life)
      ? life.writtenAt === life.confirmedAt
        ? "Written"
        : "Confirmed"
      : life.status

/** What is stored now. */
const storedNow = Effect.fn("ProtocolReplay.storedNow")(function* (hosted: Hosted): Effect.fn.Return<Stored> {
  const life = yield* hosted.imports.get(Import.ref(importId))
  const { rows } = yield* Ref.get(hosted.rows.ref)
  const each = yield* Effect.forEach(
    names,
    ([name, sku]) =>
      Effect.map(hosted.items.get(Item.ref(`${organizationId}/${sku}`)), (state) => ({
        name,
        status: ItemState.guards.Stored(state) ? (state.version === "edited" ? "Edited" : "Stored") : state.status,
        held: HashMap.has(rows, `${organizationId}/${sku}`)
      })),
    { concurrency: 1 }
  )
  return {
    phase: phaseOf(life),
    item: R.fromEntries(A.map(each, ({ name, status }) => [name, status] as const)),
    rows: R.fromEntries(A.map(each, ({ name, held }) => [name, held] as const))
  }
})

/** Whether what is stored is what the model says. */
const agrees = ({ got, want }: { readonly got: Stored; readonly want: Stored }): boolean =>
  got.phase === want.phase &&
  A.every(names, ([name]) => got.item[name] === want.item[name] && got.rows[name] === want.rows[name])

/** A step whose stored state differs from the model's, named by its place in the trace and its action. */
export interface Mismatch {
  readonly step: number
  readonly action: string
  readonly want: Stored
  readonly got: Stored
}

/** What one action of the model is played with: the real model, the step and the count of retries and nudges. */
interface Playing {
  readonly hosted: Hosted
  readonly step: Step
  readonly again: Ref.Ref<number>
}

/** `press`: the owner presses Confirm under the confirm's own command id. */
const press = Effect.fn("ProtocolReplay.press")(function* ({ hosted }: Playing): Effect.fn.Return<void> {
  yield* hosted.imports
    .send(
      ConfirmImport.Command.make({
        importId,
        planId: confirmId,
        seen: 0,
        planAt: 0,
        shown: "reviewed",
        plan: "reviewed",
        created: 2,
        updated: 0,
        already: 0,
        notImported: 0
      }),
      { commandId: confirmId }
    )
    .pipe(Effect.provideService(CurrentActor, owner), Effect.exit)
})

/** `settle`: the host runs what is due. */
const settle = ({ hosted }: Playing): Effect.Effect<void> => hosted.drain

/** `project`: `ItemRows` is let through for one drain, after an edit of the nudge item that reaches it. */
const project = Effect.fn("ProtocolReplay.project")(function* ({
  hosted,
  again
}: Playing): Effect.fn.Return<void, StorageUnavailable> {
  yield* Ref.set(hosted.open, true)
  const nudges = yield* Ref.updateAndGet(again, Num.increment)
  const nudged = yield* hosted.items.get(Item.ref(`${organizationId}/${nudgeSku}`))
  const first = yield* Effect.fromOption(A.head(readyRows)).pipe(broken("The plan has no ready row"))
  if (ItemState.guards.Stored(nudged)) {
    const fields = yield* fieldsOf({ row: first, name: `Nudge ${nudges}`, sku: nudgeSku })
    yield* hosted.items
      .send(
        ReplaceItem.Command.make({
          organizationId,
          sku: nudgeSku,
          expect: nudged.version,
          fields,
          version: `nudge-${nudges}`,
          importId: otherImport,
          confirm: "nudge"
        })
      )
      .pipe(Effect.provideService(CurrentActor, owner), broken("The nudge item refused a write"))
  }
  yield* hosted.drain
  yield* Ref.set(hosted.open, false)
})

/** `edit`: another member edits the picked item, if it is stored. */
const edit = Effect.fn("ProtocolReplay.edit")(function* ({ hosted, step }: Playing): Effect.fn.Return<void> {
  const sku = step.picked.pipe(
    O.flatMap((name) => A.findFirst(names, ([named]) => named === name)),
    O.map(([, s]) => s)
  )
  const row = A.findFirst(readyRows, (planned) => O.contains(sku, planned.sku))
  if (O.isNone(row)) return
  const stored = yield* hosted.items.get(Item.ref(`${organizationId}/${row.value.sku}`))
  if (!ItemState.guards.Stored(stored)) return
  const fields = yield* fieldsOf({ row: row.value, name: "Edited by Dana", sku: row.value.sku })
  yield* hosted.items
    .send(
      ReplaceItem.Command.make({
        organizationId,
        sku: row.value.sku,
        expect: stored.version,
        fields,
        version: "edited",
        importId: otherImport,
        confirm: "edit"
      })
    )
    .pipe(Effect.provideService(CurrentActor, editor), broken("A stored item refused an edit on its own version"))
})

/** `takeBack`: the owner takes the import back, on the change it last showed. */
const takeBack = Effect.fn("ProtocolReplay.takeBack")(function* ({ hosted }: Playing): Effect.fn.Return<void> {
  const life = yield* hosted.imports.get(Import.ref(importId))
  const seen = ImportState.guards.Imported(life) ? life.changes : 0
  yield* hosted.imports
    .send(TakeBackImport.Command.make({ importId, seen, kept: 0, keptReplaced: 0 }))
    .pipe(Effect.provideService(CurrentActor, owner), Effect.exit)
})

/** `retryWriter`: the writer started again under a fresh key, as after a stop. */
const retryWriter = Effect.fn("ProtocolReplay.retryWriter")(function* ({
  hosted,
  again
}: Playing): Effect.fn.Return<void> {
  const n = yield* Ref.updateAndGet(again, Num.increment)
  yield* hosted.writer.start(`${organizationId}/${confirmId}#again${n}`, { importId, organizationId, confirmId, by })
})

/** `retryWalk`: the take-back's walk started again under a fresh key, as after a stop. */
const retryWalk = Effect.fn("ProtocolReplay.retryWalk")(function* ({ hosted, again }: Playing): Effect.fn.Return<void> {
  const n = yield* Ref.updateAndGet(again, Num.increment)
  const life = yield* hosted.imports.get(Import.ref(importId))
  const change = ImportState.guards.TakenBack(life) ? life.tookBackAt : 0
  yield* hosted.walker.start(`takeback:${importId}:${change}#again${n}`, {
    importId,
    organizationId,
    change,
    since: 0,
    by
  })
})

/** Plays one action of the model on the real model; `init` and any other name play nothing. */
const play = (playing: Playing): Effect.Effect<void, StorageUnavailable> =>
  Match.value(playing.step.action).pipe(
    Match.when("press", () => press(playing)),
    Match.when("settle", () => settle(playing)),
    Match.when("project", () => project(playing)),
    Match.when("edit", () => edit(playing)),
    Match.when("takeBack", () => takeBack(playing)),
    Match.when("retryWriter", () => retryWriter(playing)),
    Match.when("retryWalk", () => retryWalk(playing)),
    Match.orElse(() => Effect.void)
  )

/** Replays one trace on a fresh real model; the first step where what is stored differs from the model, if any. */
export const replay = Effect.fn("ProtocolReplay.replay")(function* (
  steps: ReadonlyArray<Step>
): Effect.fn.Return<O.Option<Mismatch>, StorageUnavailable, Scope.Scope> {
  const hosted = yield* fresh()
  const again = yield* Ref.make(0)
  return yield* Effect.reduce(
    steps,
    () => O.none<Mismatch>(),
    (found, step) =>
      O.isSome(found)
        ? Effect.succeed(found)
        : play({ hosted, step, again }).pipe(
            Effect.andThen(storedNow(hosted)),
            Effect.map((got): O.Option<Mismatch> => {
              const want: Stored = {
                phase: step.expected.phase,
                item: R.fromEntries(step.expected.item["#map"]),
                rows: R.fromEntries(step.expected.rows["#map"])
              }
              return agrees({ got, want }) ? O.none() : O.some({ step: step.index, action: step.action, want, got })
            })
          )
  )
})
