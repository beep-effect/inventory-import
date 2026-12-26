/**
 * Where the import's view reads which rows it created and what the rules fixed: from the model's rows once they hold the
 * confirm in force, and after a take-back from the import store. The one thing not to break: the view never gives an
 * earlier confirm's numbers for a confirm the model has not written yet, and never two stores' numbers that disagree.
 *
 * @packageDocumentation
 */

import { describe, expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import type { ImportResultStoreShape } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { ImportResultStore } from "@inventory/catalog-domain/Draft/ImportResultStore.port"
import { FixedCounts, NotConfirmedResult } from "@inventory/catalog-domain/Draft/values/StoredResult.value"
import type { ImportCommandsShape } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { ImportCommands } from "@inventory/catalog-domain/Import/ImportCommands.port"
import { importsEndpoints } from "@inventory/catalog-domain/Import/Imports.handler"
import type { TakeBackPreviewStoreShape } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import { TakeBackPreviewStore } from "@inventory/catalog-domain/Import/TakeBackPreviewStore.port"
import type { StoredTakeBackPreview } from "@inventory/catalog-domain/Import/values/StoredTakeBackPreview.value"
import {
  CountedPreview,
  NotConfirmedPreview
} from "@inventory/catalog-domain/Import/values/StoredTakeBackPreview.value"
import { TakeBackPreviewRead } from "@inventory/catalog-domain/Import/values/TakeBackPreviewRead.value"
import type { OrganizationId } from "@inventory/kernel/Ids"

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

/** Numbers no confirm of the five lines has, so a view that says them read them from the model. */
const ofTheModel = FixedCounts.make({ rows: 1, cells: 9 })

/** The endpoints of a server whose model holds `written` as the import's last confirm, or no confirm of it. */
const endpointsWhere = Effect.fnUntraced(function* (model: {
  readonly confirmed: boolean
  readonly written: string
}): Effect.fn.Return<Endpoints, never, Needs> {
  const read: StoredTakeBackPreview = model.confirmed
    ? CountedPreview.make({ preview: TakeBackPreviewRead.nothing() })
    : NotConfirmedPreview.make({})
  const preview: TakeBackPreviewStoreShape["preview"] = dual(
    2,
    Effect.fnUntraced(function* (
      _self: string,
      _organizationId: OrganizationId
    ): Effect.fn.Return<StoredTakeBackPreview> {
      return yield* Effect.succeed(read)
    })
  )
  const created: TakeBackPreviewStoreShape["created"] = () => Effect.succeed([{ rowNumber: 3, part: 0 }])
  const latest: ImportResultStoreShape["latest"] = () => Effect.succeed(NotConfirmedResult.make({}))
  const fixed: ImportResultStoreShape["fixed"] = ({ confirm }) =>
    Effect.succeed(confirm === model.written ? O.some(ofTheModel) : O.none())
  const outcomes: ImportResultStoreShape["outcomes"] = () => Effect.succeed({ entries: [], cursor: null })
  const history: ImportResultStoreShape["history"] = () => Effect.succeed([])
  return yield* importsEndpoints.pipe(
    Effect.provideService(TakeBackPreviewStore, TakeBackPreviewStore.of({ preview, created })),
    Effect.provideService(ImportResultStore, ImportResultStore.of({ latest, fixed, outcomes, history }))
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
      "is the model's where it holds the confirm in force",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs> {
        const [, second] = yield* confirmedTwice()
        const written = yield* lastOf(second)
        const imports = yield* endpointsWhere({ confirmed: true, written })
        const view = yield* imports.get({ params: { id: second.id }, query: { row: [] } }).pipe(as(marcus))
        expect(said(view)).toEqual({
          createdIds: ["row-3"],
          createdRows: [3],
          fixed: O.some({ rows: 1, cells: 9 })
        })
      })
    )

    it.effect(
      "is not said while the model still writes that confirm, and the rows created are the import store's",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs> {
        const [first, second] = yield* confirmedTwice()
        const earlier = yield* lastOf(first)
        expect(second.createdIds).not.toEqual(["row-3"])
        const imports = yield* endpointsWhere({ confirmed: true, written: earlier })
        const view = yield* imports.get({ params: { id: second.id }, query: { row: [] } }).pipe(as(marcus))
        expect(said(view)).toEqual({ ...said(second), fixed: O.none() })
      })
    )

    it.effect(
      "is not the first confirm's while the model still names that one as in force after a second",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs> {
        const [first, second] = yield* confirmedTwice()
        const written = yield* lastOf(first)
        const commands = yield* ImportCommands
        const confirmInForce: ImportCommandsShape["confirmInForce"] = () => Effect.succeedSome(written)
        const behind = ImportCommands.of(Struct.assign(commands, { confirmInForce }))
        const imports = yield* endpointsWhere({ confirmed: true, written }).pipe(
          Effect.provideService(ImportCommands, behind)
        )
        const view = yield* imports.get({ params: { id: second.id }, query: { row: [] } }).pipe(as(marcus))
        expect(said(view)).toEqual({ ...said(second), fixed: O.none() })
      })
    )

    it.effect(
      "is the import store's after a take-back the model has not walked yet, so the import still opens",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failures, Needs> {
        const [, second] = yield* confirmedTwice()
        const written = yield* lastOf(second)
        const params = { id: second.id }
        const taking = yield* importsEndpoints
        yield* taking.takeBack({ params, payload: takeBackPress() }).pipe(as(marcus))
        // The model still names the confirm as in force, and still counts what the rules fixed in it.
        const commands = yield* ImportCommands
        const confirmInForce: ImportCommandsShape["confirmInForce"] = () => Effect.succeedSome(written)
        const behind = ImportCommands.of(Struct.assign(commands, { confirmInForce }))
        const imports = yield* endpointsWhere({ confirmed: true, written }).pipe(
          Effect.provideService(ImportCommands, behind)
        )
        const view = yield* imports.get({ params, query: { row: [] } }).pipe(as(marcus))
        expect(view.status).toBe("TakenBack")
        expect(said(view).fixed).toEqual(O.some({ rows: 0, cells: 0 }))
      })
    )
  })
})
