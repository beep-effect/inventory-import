/**
 * A model binding answered in process, as the site's tests stand the model's Worker behind it.
 *
 * @packageDocumentation
 */

import type * as Effect from "effect/Effect"
import type * as Scope from "effect/Scope"
import * as HttpEffect from "effect/http/HttpEffect"
import type * as HttpServerRequest from "effect/http/HttpServerRequest"
import type * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { ModelBinding } from "../../../src/server/Models.service.ts"

/** A binding whose every request `answer` answers, as a Worker answers its `fetch`. */
export const answeredBy = <E>(
  answer: Effect.Effect<HttpServerResponse.HttpServerResponse, E, HttpServerRequest.HttpServerRequest | Scope.Scope>
): ModelBinding => {
  const handler = HttpEffect.toWebHandler(answer)
  return { fetch: (input, init) => handler(new Request(input, init)) }
}
