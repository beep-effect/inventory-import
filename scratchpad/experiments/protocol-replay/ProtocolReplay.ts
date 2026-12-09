/**
 * protocol-replay: the thin driver of trial 1. It reads the traces Quint writes of `model/confirmWalk.qnt`
 * (`quint run --mbt --out-itf`), plays each action on the catalog's real model hosted on the memory host (the
 * registered sagas `CreateItems` and `TakeBackItems` and the policies that start them), and after each step compares
 * what is stored with the model's state.
 *
 * One action is one call: `press` sends the confirm with the confirm's id as its command id; `settle` drains the host
 * with `ItemRows` held back at its port; `project` drains it with `ItemRows` let through; `edit` replaces a stored item
 * on its version; `takeBack` sends the take-back; `retryWriter` and `retryWalk` start the same saga again under a
 * fresh key, a run executed again from the top.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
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
import { ItemRowsMemory, itemRowsMemory } from "@inventory/catalog-domain/Item/ItemRowStore.memory"
import { ItemRowStore } from "@inventory/catalog-domain/Item/ItemRowStore.port"
import * as CreateItem from "@inventory/catalog-domain/Item/commands/CreateItem.command"
import * as ReplaceItem from "@inventory/catalog-domain/Item/commands/ReplaceItem.command"
import type { ItemRowWrite } from "@inventory/catalog-domain/Item/values/ItemRowWrite.value"
import { columnLetter } from "@inventory/catalog-domain/Reading/SheetLayout.rules"
import { itemsOfRow, review } from "@inventory/catalog-domain/Review/Review.rules"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { EveryoneStillIn } from "./EveryoneStillIn.ts"
import type { Expected, TraceFile } from "./Trace.schema.ts"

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

const organizationId = "org_replay"
const by = "ana"
const owner = Actor.make({ organizationId, memberId: by, name: "Ana", role: "editor", agent: O.none() })
const editor = Actor.make(Struct.assign(owner, { memberId: "dana", name: "Dana" }))
const importId = ImportId.make("00000000-0000-4000-8000-000000000901")
const confirmId = ConfirmId.make("00000000-0000-4000-8000-000000000902")

/** The model's items and the SKUs the file gives them. */
export const skuOf = { a: "AAA-0001", b: "AAA-0002" } as const

/** The SKU of a model's item by its name in the model. */
const skuAt = (name: string): string => (name === "a" ? skuOf.a : skuOf.b)

const headings = ["SKU", "Name", "Category", "Unit", "Cost"] as const
const lines: ReadonlyArray<Record<(typeof headings)[number], string>> = [
  { SKU: skuOf.a, Name: "Crate", Category: "packaging", Unit: "EA", Cost: "2" },
  { SKU: skuOf.b, Name: "Bolt", Category: "components", Unit: "EA", Cost: "1" }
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
const itemText = S.fromJsonString(ItemFields)
const otherImport = ImportId.make("00000000-0000-4000-8000-000000000903")
const nudgeSku = "ZZZ-0001"

/** The nudge item's record at a version: the first row's record under its own SKU and a name of that version. */
const nudgeFields = Effect.fn("ProtocolReplay.nudgeFields")(function* (version: string): Effect.fn.Return<string> {
  const first = yield* Effect.fromOption(A.findFirst(plan.rows, PlannedRow.guards.Ready)).pipe(Effect.orDie)
  return yield* S.encodeEffect(itemText)(
    ItemFields.make(Struct.assign(first.item, { sku: nudgeSku, name: `Nudge ${version}` }))
  ).pipe(Effect.orDie)
})

/** The saga clients, under the keys the library gives them (`alchemy/Domain/Saga/<name>`). */
type Client = Saga.Client<string, unknown, unknown, unknown>

/** `CreateItems`' client. */
export interface WriterShape {
  readonly start: Client["start"]
  readonly get: Client["get"]
}
class Writer extends Context.Service<Writer, WriterShape>()("alchemy/Domain/Saga/CreateItems") {}

/** `TakeBackItems`' client. */
export interface WalkerShape {
  readonly start: Client["start"]
  readonly get: Client["get"]
}
class Walker extends Context.Service<Walker, WalkerShape>()("alchemy/Domain/Saga/TakeBackItems") {}

/** A gate at `ItemRowStore`'s writes: shut, a write is refused as storage unavailable and the host gives the batch again later. */
interface Gate {
  readonly open: Ref.Ref<boolean>
}

/** A fresh real model on the memory host, with `ItemRows` held behind a gate, and the import staged. */
const fresh = Effect.fn("ProtocolReplay.fresh")(function* (): Effect.fn.Return<
  {
    readonly memory: ReturnType<typeof InMemory.make>
    readonly model: Context.Context<Import | Item | ItemRowsMemory | ConfirmPlanStore>
    readonly gate: Gate
  },
  StorageUnavailable,
  Scope.Scope
> {
  const memory = yield* Effect.clockWith((clock) =>
    Effect.succeed(InMemory.make({ manual: true, now: () => clock.currentTimeMillisUnsafe() }))
  )
  const gate: Gate = { open: yield* Ref.make(false) }
  const gatedRows = ItemRowStore.pipe(
    Effect.service,
    Effect.map((inner) =>
      ItemRowStore.of({
        ...inner,
        write: dual(
          2,
          Effect.fn("ItemRowStore.write")(function* (
            writes: ReadonlyArray<ItemRowWrite>,
            organization: string
          ): Effect.fn.Return<void, StorageUnavailable> {
            if (!(yield* Ref.get(gate.open))) {
              return yield* StorageUnavailable.make({ during: "Write" })
            }
            yield* inner.write(writes, organization)
          })
        )
      })
    ),
    Layer.effect(ItemRowStore),
    Layer.provideMerge(itemRowsMemory)
  )
  const model = yield* Layer.build(
    Catalog.layer(CatalogHandlers).pipe(
      Layer.provide(memory.layer),
      Layer.provide(EveryoneStillIn),
      Layer.provideMerge(Layer.provideMerge(importResultsMemory, ConfirmPlanStoreMemory)),
      Layer.provideMerge(Layer.provideMerge(HeldItemsMemory, gatedRows)),
      Layer.provide(draftRowsMemory)
    )
  ).pipe(Effect.orDie)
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
  yield* Context.get(model, Import)
    .import(
      Import.ref(importId),
      [ImportStaged.Event.make({ organizationId, fileName: table.fileName, rows: 2, columns: "by heading", by })],
      { commandId: "stage-replay" }
    )
    .pipe(Effect.orDie)
  // The nudge item: of the same organization, written by no import of the model, its row stored while the gate is open.
  yield* Ref.set(gate.open, true)
  yield* Context.get(model, Item)
    .send(
      CreateItem.Command.make({
        organizationId,
        sku: nudgeSku,
        fields: yield* nudgeFields("nudge-0"),
        version: "nudge-0",
        importId: otherImport,
        confirm: "nudge",
        row: 1,
        part: 0
      })
    )
    .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
  yield* Effect.repeat(memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis"))), { times: 2 })
  yield* Ref.set(gate.open, false)
  return { memory, model, gate }
})

/** What is stored, read as the model names it. */
const storedNow = Effect.fn("ProtocolReplay.storedNow")(function* (
  model: Context.Context<Import | Item | ItemRowsMemory>
): Effect.fn.Return<{
  readonly phase: string
  readonly item: Record<string, string>
  readonly rows: Record<string, boolean>
}> {
  const life = yield* Context.get(model, Import).get(Import.ref(importId))
  const phase = ImportState.guards.TakenBack(life)
    ? life.walkedAt === life.tookBackAt
      ? "Walked"
      : "TakenBack"
    : ImportState.guards.Imported(life)
      ? life.writtenAt === life.confirmedAt
        ? "Written"
        : "Confirmed"
      : life.status
  const { rows } = yield* Ref.get(Context.get(model, ItemRowsMemory).ref)
  const item: Record<string, string> = {}
  const held: Record<string, boolean> = {}
  for (const [name, sku] of Object.entries(skuOf)) {
    const state = yield* Context.get(model, Item).get(Item.ref(`${organizationId}/${sku}`))
    item[name] = state.status === "Stored" ? (state.version === "edited" ? "Edited" : "Stored") : state.status
    held[name] = HashMap.has(rows, `${organizationId}/${sku}`)
  }
  return { phase, item, rows: held }
})

/** A step whose stored state differs from the model's, named by its place in the trace and its action. */
export type Mismatch = { readonly step: number; readonly action: string; readonly want: unknown; readonly got: unknown }

/** Replays one trace on a fresh real model; the first step where what is stored differs from the model, if any. */
export const replay = Effect.fn("ProtocolReplay.replay")(function* (
  steps: ReadonlyArray<Step>
): Effect.fn.Return<O.Option<Mismatch>, StorageUnavailable, Scope.Scope> {
  const { memory, model, gate } = yield* fresh()
  const imports = Context.get(model, Import)
  const items = Context.get(model, Item)
  const tick = memory.control.drain.pipe(Effect.andThen(TestClock.adjust("100 millis")))
  const drain = Effect.repeat(tick, { times: 4 })
  let retries = 0
  let nudges = 0
  for (const step of steps) {
    if (step.action === "press") {
      yield* imports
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
    } else if (step.action === "settle") {
      yield* drain
    } else if (step.action === "project") {
      // The host gives a refused batch again when the next event reaches its key: an edit of the nudge item.
      yield* Ref.set(gate.open, true)
      nudges += 1
      const nudged = yield* items.get(Item.ref(`${organizationId}/${nudgeSku}`))
      yield* items
        .send(
          ReplaceItem.Command.make({
            organizationId,
            sku: nudgeSku,
            expect: nudged.status === "Stored" ? nudged.version : "none",
            fields: yield* nudgeFields(`nudge-${nudges}`),
            version: `nudge-${nudges}`,
            importId: otherImport,
            confirm: "nudge"
          })
        )
        .pipe(Effect.provideService(CurrentActor, owner), Effect.orDie)
      yield* drain
      yield* Ref.set(gate.open, false)
    } else if (step.action === "edit") {
      const row = A.findFirst(
        plan.rows,
        (planned) => PlannedRow.guards.Ready(planned) && O.contains(O.map(step.picked, skuAt), planned.sku)
      )
      const sku = O.match(row, { onNone: () => "none", onSome: (found) => found.sku })
      const stored = yield* items.get(Item.ref(`${organizationId}/${sku}`))
      if (stored.status === "Stored" && O.isSome(row) && PlannedRow.guards.Ready(row.value)) {
        const fields = yield* S.encodeEffect(itemText)(
          ItemFields.make(Struct.assign(row.value.item, { name: "Edited by Dana" }))
        ).pipe(Effect.orDie)
        yield* items
          .send(
            ReplaceItem.Command.make({
              organizationId,
              sku,
              expect: stored.version,
              fields,
              version: "edited",
              importId: otherImport,
              confirm: "edit"
            })
          )
          .pipe(Effect.provideService(CurrentActor, editor), Effect.orDie)
      }
    } else if (step.action === "takeBack") {
      const life = yield* imports.get(Import.ref(importId))
      const seen = ImportState.guards.Unstaged(life) ? 0 : life.changes
      yield* imports
        .send(TakeBackImport.Command.make({ importId, seen, kept: 0, keptReplaced: 0 }))
        .pipe(Effect.provideService(CurrentActor, owner), Effect.exit)
    } else if (step.action === "retryWriter") {
      retries += 1
      yield* Context.getUnsafe(model, Writer).start(`${organizationId}/${confirmId}#again${retries}`, {
        importId,
        organizationId,
        confirmId,
        by
      })
    } else if (step.action === "retryWalk") {
      retries += 1
      const life = yield* imports.get(Import.ref(importId))
      const change = ImportState.guards.Unstaged(life) ? 0 : life.tookBackAt
      yield* Context.getUnsafe(model, Walker).start(`takeback:${importId}:${change}#again${retries}`, {
        importId,
        organizationId,
        change,
        since: 0,
        by
      })
    }
    const got = yield* storedNow(model)
    const want = {
      phase: step.expected.phase,
      item: Object.fromEntries(step.expected.item["#map"]),
      rows: Object.fromEntries(step.expected.rows["#map"])
    }
    if (JSON.stringify(got) !== JSON.stringify(want)) {
      return O.some({ step: step.index, action: step.action, want, got })
    }
  }
  return O.none()
})
