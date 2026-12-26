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
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import type { ImportResultStoreShape } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { FixedCounts, StoredResult, WrittenResult } from "@inventory/catalog-domain/Draft/values/StoredResult.value"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"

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

describe("what an import created and fixed, in its view", () => {
  layer(App, { buildPerTest: true })("with a model", (it) => {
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
