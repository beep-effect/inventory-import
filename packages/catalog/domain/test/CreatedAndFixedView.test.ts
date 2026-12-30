/**
 * Where the import's view reads which rows it created and what the rules fixed: the rows from the items it still has, and
 * the fixes from its last confirm's stored rows. The one thing not to break: the view never gives
 * an earlier confirm's numbers for a confirm whose rows are not stored yet.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { fieldsOf } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { CatalogMemoryRef, confirmLanded } from "@inventory/catalog-domain/Catalog.memory"
import type { ImportResultStoreShape } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { FixedCounts, StoredResult, WrittenResult } from "@inventory/catalog-domain/Draft/values/StoredResult.value"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import { ConfirmPlan } from "@inventory/catalog-domain/values/ConfirmPlan.value"
import { PlannedRow } from "@inventory/catalog-domain/values/PlannedRow.value"

import { catalogOverTwin } from "./modelOverTwin.ts"
import { as, confirmPress, fiveLines, marcus, stage, tableOf, takeBackPress } from "./support.ts"

type Endpoints = Effect.Success<typeof importsEndpoints>
type Needs = Effect.Services<typeof importsEndpoints>
type Failures =
  | Effect.Error<ReturnType<typeof stage>>
  | Effect.Error<ReturnType<Endpoints["commit"]>>
  | Effect.Error<ReturnType<Endpoints["reopen"]>>
  | Effect.Error<ReturnType<Endpoints["get"]>>
  | Effect.Error<ReturnType<Endpoints["takeBack"]>>
  | Cause.NoSuchElementError

const App = Layer.mergeAll(catalogOverTwin, SecureRandom.layerWebCrypto)

/** Numbers no confirm of the five lines has, so a view that says them read them from the stored rows. */
const ofTheRows = FixedCounts.make({ rows: 1, cells: 9 })

/** The endpoints of a server whose stored rows hold `written` as the import's last confirm. */
const endpointsWhere = Effect.fnUntraced(function* (written: string): Effect.fn.Return<Endpoints, never, Needs> {
  const results = yield* ImportResultStore
  const latest: ImportResultStoreShape["latest"] = (asked) =>
    Effect.map(results.latest(asked), (held) =>
      StoredResult.guards.Written(held)
        ? WrittenResult.make(Struct.assign(held, { confirm: written, fixed: ofTheRows }))
        : held
    )
  return yield* importsEndpoints.pipe(
    Effect.provideService(ImportResultStore, ImportResultStore.of(Struct.assign(results, { latest })))
  )
})

/** The confirm in force of a view. */
const lastOf = ({ history }: ImportView) =>
  A.findLast(history, ImportEvent.guards.Confirmed).pipe(
    Effect.fromOption,
    Effect.map(({ batchId }): string => batchId)
  )

/** The five lines confirmed, opened again and confirmed a second time: the views after each confirm. */
const confirmedTwice = Effect.fnUntraced(function* (): Effect.fn.Return<
  readonly [ImportView, ImportView],
  Failures,
  Needs
> {
  const imports = yield* importsEndpoints
  const staged = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
  const params = { id: staged.id }
  const first = yield* imports.commit({ params, payload: ConfirmRequest.make(confirmPress()) }).pipe(as(marcus))
  yield* imports.reopen({ params }).pipe(as(marcus))
  const second = yield* imports.commit({ params, payload: ConfirmRequest.make(confirmPress()) }).pipe(as(marcus))
  return [first, second] as const
})

/** What a view says the import created and the rules fixed. */
const said = (view: ImportView) => ({
  createdIds: view.createdIds,
  createdRows: view.createdRows,
  fixed: O.map(view.result, ({ fixed }) => Struct.pick(fixed, ["rows", "cells"]))
})

/** The stored crate of the five lines as row 2 of a file: replaced by it, or found already there. */
const crateRow = Effect.gen(function* () {
  const state = yield* Effect.flatMap(CatalogMemoryRef, Ref.get)
  const crate = yield* Effect.fromOption(A.findFirst(state.items, ({ item }) => item.sku === "AAA-0001"))
  const row = { rowNumber: 2, part: 0, sku: crate.item.sku, name: "Pine Crate" }
  const item = ItemFields.make(Struct.assign(fieldsOf(crate.item), { name: row.name }))
  return {
    replaced: PlannedRow.cases.Update.make({ ...row, item, changes: [] }),
    there: PlannedRow.cases.Already.make({ ...row, reason: "as stored" })
  }
})

/** Moves the stored crate one version on, as an edit on Items does. */
const crateEdited = Effect.gen(function* () {
  const memory = yield* CatalogMemoryRef
  yield* Ref.update(memory, (state) =>
    Struct.assign(state, {
      items: A.map(state.items, (entry) =>
        entry.item.sku === "AAA-0001"
          ? Struct.assign(entry, { item: Struct.assign(entry.item, { revision: entry.item.revision + 1 }) })
          : entry
      )
    })
  )
})

/** The five lines confirmed, which stores the crate: the import's id. */
const fiveStored = Effect.gen(function* () {
  const imports = yield* importsEndpoints
  const { id } = yield* stage(tableOf({ fileName: "five.csv", lines: fiveLines })).pipe(as(marcus))
  yield* imports.commit({ params: { id }, payload: ConfirmRequest.make(confirmPress()) }).pipe(as(marcus))
  return id
})

/** Lands a confirm of `row` alone on the import `id`. */
const rowLanded = Effect.fnUntraced(function* (input: {
  readonly id: ImportId
  readonly row: PlannedRow
}): Effect.fn.Return<void, never, CatalogMemoryRef> {
  const memory = yield* CatalogMemoryRef
  const plan = ConfirmPlan.make({ draft: input.id, rows: [input.row] })
  yield* confirmLanded({ memory, actor: marcus, importId: input.id, press: confirmPress().commandId, plan })
})

/** What row 2 of the import `id` reads once the import is taken back. */
const crateTakenBack = Effect.fnUntraced(function* (
  id: ImportId
): Effect.fn.Return<O.Option<string>, Failures, Needs | CatalogMemoryRef> {
  const imports = yield* importsEndpoints
  yield* imports.takeBack({ params: { id }, payload: takeBackPress() }).pipe(as(marcus))
  const { outcomes } = yield* Effect.flatMap(CatalogMemoryRef, Ref.get)
  return O.map(
    A.findFirst(outcomes, (row) => row.importId === id && row.rowNumber === 2),
    ({ outcome }) => outcome
  )
})

describe("what an import created and fixed, in its view", () => {
  layer(App, { buildPerTest: true })("with a model", (it) => {
    it.effect(
      "a row an earlier confirm replaced reads taken back once its item is put back",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs | CatalogMemoryRef> {
        const imports = yield* importsEndpoints
        yield* fiveStored
        const { replaced, there } = yield* crateRow
        const { id } = yield* stage(tableOf({ fileName: "pine.csv", lines: A.take(fiveLines, 1) })).pipe(as(marcus))
        yield* rowLanded({ id, row: replaced })
        yield* imports.reopen({ params: { id } }).pipe(as(marcus))
        yield* rowLanded({ id, row: there })
        const read = yield* crateTakenBack(id)
        expect(read).toEqual(O.some("TakenBack"))
      })
    )

    it.effect(
      "a row with one replace put back and an edited one still standing keeps its outcome",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs | CatalogMemoryRef> {
        const imports = yield* importsEndpoints
        yield* fiveStored
        const { replaced } = yield* crateRow
        const { id } = yield* stage(tableOf({ fileName: "pine.csv", lines: A.take(fiveLines, 1) })).pipe(as(marcus))
        yield* rowLanded({ id, row: replaced })
        yield* crateEdited
        yield* imports.reopen({ params: { id } }).pipe(as(marcus))
        yield* rowLanded({ id, row: replaced })
        const read = yield* crateTakenBack(id)
        expect(read).toEqual(O.some("Updated"))
      })
    )

    it.effect(
      "a row whose created item goes while its edited replace of another stands keeps its outcome",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs | CatalogMemoryRef> {
        const imports = yield* importsEndpoints
        yield* fiveStored
        const { replaced } = yield* crateRow
        const { id } = yield* stage(tableOf({ fileName: "pine.csv", lines: A.take(fiveLines, 1) })).pipe(as(marcus))
        const sku = "PNE-0001"
        const created = PlannedRow.cases.Ready.make({
          ...Struct.pick(replaced, ["rowNumber", "part", "name", "changes"]),
          sku,
          item: ItemFields.make(Struct.assign(replaced.item, { sku }))
        })
        yield* rowLanded({ id, row: created })
        yield* imports.reopen({ params: { id } }).pipe(as(marcus))
        yield* rowLanded({ id, row: replaced })
        yield* crateEdited
        const read = yield* crateTakenBack(id)
        expect(read).toEqual(O.some("Updated"))
        const { items } = yield* Effect.flatMap(CatalogMemoryRef, Ref.get)
        expect(A.some(items, ({ item }) => item.sku === sku)).toBe(false)
      })
    )

    it.effect(
      "a row whose created item was edited, then replaced, keeps its outcome: the item is still there",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs | CatalogMemoryRef> {
        const imports = yield* importsEndpoints
        const id = yield* fiveStored
        yield* crateEdited
        const { replaced } = yield* crateRow
        yield* imports.reopen({ params: { id } }).pipe(as(marcus))
        yield* rowLanded({ id, row: replaced })
        const read = yield* crateTakenBack(id)
        expect(read).toEqual(O.some("Updated"))
      })
    )

    it.effect(
      "is the last confirm's where the stored rows hold the confirm in force",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs> {
        const [, second] = yield* confirmedTwice()
        const written = yield* lastOf(second)
        const imports = yield* endpointsWhere(written)
        const view = yield* imports.get({ params: { id: second.id }, query: { row: [] } }).pipe(as(marcus))
        expect(said(view)).toEqual({
          createdIds: ["row-2", "row-3", "row-4"],
          createdRows: [2, 3, 4],
          fixed: O.some({ rows: 1, cells: 9 })
        })
      })
    )

    it.effect(
      "is not said to be fixed while the stored rows hold an earlier confirm, and the rows created are still named",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs> {
        const [first, second] = yield* confirmedTwice()
        const earlier = yield* lastOf(first)
        const imports = yield* endpointsWhere(earlier)
        const view = yield* imports.get({ params: { id: second.id }, query: { row: [] } }).pipe(as(marcus))
        expect(said(view)).toEqual({ ...said(second), fixed: O.none() })
      })
    )

    it.effect(
      "is nothing after a take-back, which leaves no row of the last confirm in force",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs> {
        const [, second] = yield* confirmedTwice()
        const params = { id: second.id }
        const imports = yield* importsEndpoints
        yield* imports.takeBack({ params, payload: takeBackPress() }).pipe(as(marcus))
        const view = yield* imports.get({ params, query: { row: [] } }).pipe(as(marcus))
        expect(view.status).toBe("TakenBack")
        expect(said(view)).toEqual({ createdIds: [], createdRows: [], fixed: O.some({ rows: 0, cells: 0 }) })
      })
    )
  })
})
