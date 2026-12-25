/**
 * One import confirmed, taken back, opened again and confirmed again, the way the Result step's Take back and Review
 * again do it, with the two results it answered: the case D1 and the twins are each held to. The one thing not to
 * break: both confirms are made on the same file with the same decisions, so what each result says was fixed is the
 * same.
 *
 * @packageDocumentation
 */

import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as HttpApiClient from "effect/http-api/HttpApiClient"

import { ConfirmRequest } from "@inventory/catalog-contract/Import/Decision.payload"
import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { FileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"

import type { Api } from "../../../src/api/v1/Api.contract.ts"
import { pressed, takeBackOf } from "./press.ts"
import { upload } from "./upload.ts"

type Client = HttpApiClient.ForApi<typeof Api>
type Imports = Client["imports"]

/** Who presses, as the test's harness says it: a member to act as on D1, nobody to change on the twins. */
type Acting = <A, E, R>(effect: Effect.Effect<A, E, R>) => Effect.Effect<A, E, R>

/** The two results, the first confirm's and the second's after its take-back and Review again. */
export interface ConfirmedTwice {
  readonly first: ImportResult
  readonly again: ImportResult
}

/** Stages `table`, confirms it, takes it back, opens it again and confirms it again, every press as `acting` says. */
export const confirmTwice = Effect.fn("confirmTwice")(function* <RW = never, RR = never>(input: {
  readonly client: Client
  readonly table: StagedTable
  readonly acting: Acting
  /** Tells the catalog's model of the upload, where the app's own upload does not: the twins. The import is read again. */
  readonly recorded?: (importId: ImportId) => Effect.Effect<void, never, RR>
  /** What has to be finished in the model after the confirm, and after the take-back, before the next press. */
  readonly wait: {
    readonly written: (importId: ImportId) => Effect.Effect<void, never, RW>
    readonly takenBack: (importId: ImportId) => Effect.Effect<unknown, never, RW>
  }
}): Effect.fn.Return<
  ConfirmedTwice,
  | FileProblem
  | Effect.Error<ReturnType<typeof upload>>
  | Effect.Error<ReturnType<Imports["get"]>>
  | Effect.Error<ReturnType<Imports["commit"]>>
  | Effect.Error<ReturnType<Imports["takeBack"]>>
  | Effect.Error<ReturnType<Imports["reopen"]>>,
  Effect.Services<ReturnType<typeof upload>> | RW | RR
> {
  const { client, table, acting, wait } = input
  const uploaded = yield* upload({ client, table }).pipe(acting)
  const params = { id: uploaded.id }
  const read = yield* O.fromUndefinedOr(input.recorded).pipe(
    O.map((recorded) =>
      Effect.andThen(recorded(uploaded.id), client.imports.get({ params, query: { row: [] } }).pipe(acting))
    ),
    Effect.transposeOption
  )
  const staged = O.getOrElse(read, () => uploaded)
  const confirmed = yield* client.imports
    .commit({
      params,
      payload: ConfirmRequest.make(pressed(staged))
    })
    .pipe(acting)
  yield* wait.written(staged.id)
  const back = yield* client.imports.takeBack({ params, payload: takeBackOf(confirmed) }).pipe(acting)
  assertTrue(back.status === "TakenBack", "expected the first confirm taken back")
  yield* wait.takenBack(staged.id)
  const reopened = yield* client.imports.reopen({ params }).pipe(acting)
  const again = yield* client.imports
    .commit({
      params,
      payload: ConfirmRequest.make(pressed(reopened))
    })
    .pipe(acting)
  assertTrue(O.isSome(confirmed.result) && O.isSome(again.result), "expected both confirms to have a result")
  return { first: confirmed.result.value, again: again.result.value }
})
