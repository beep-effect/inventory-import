/**
 * An import's result as its page shows it after a confirm. A confirm answers before the model has written its items,
 * and the page reads the import again until its result is there: the one thing not to break is that a test waits for
 * the model here, and never reads a result out of the confirm's own answer, which has one or not by chance.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as HttpApiClient from "effect/http-api/HttpApiClient"

import type { ImportView } from "@inventory/catalog-contract/Import/Import.read"
import type { ImportResult } from "@inventory/catalog-contract/Import/values/ImportResult.value"

import type { Api } from "../../../src/api/v1/Api.contract.ts"
import type { Models } from "../../../src/server/Models.service.ts"
import { as } from "./app.ts"
import { resultWritten } from "./model.ts"

type Imports = HttpApiClient.ForApi<typeof Api>["imports"]

/** Waits for the model to write the last confirm of `importId`, then answers the import as read, and its result. */
export const resultShown = Effect.fn("test.resultShown")(function* (input: {
  readonly client: { readonly imports: Imports }
  readonly importId: ImportView["id"]
  readonly memberId: string
}): Effect.fn.Return<
  { readonly view: ImportView; readonly result: ImportResult },
  Effect.Error<ReturnType<Imports["get"]>>,
  Models | Effect.Services<ReturnType<Imports["get"]>>
> {
  const { client, importId, memberId } = input
  yield* resultWritten({ importId, memberId })
  const view = yield* client.imports.get({ query: { row: [] }, params: { id: importId } }).pipe(as(memberId))
  const result = yield* Effect.fromOption(view.result).pipe(Effect.orDie)
  return { view, result }
})
