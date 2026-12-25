/**
 * Exercise the same private service binding as the model Worker. Only the Git Worker
 * has the registry and repository namespaces needed to run the Git service.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import type * as F from "effect/Function"
import * as P from "effect/Predicate"
import * as HttpEffect from "effect/http/HttpEffect"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

interface Bindings {
  readonly HISTORY: { readonly catalogue: (call: unknown) => unknown }
}

/**
 * Pass the fixture to the Git Worker's RPC method and return its answer unchanged.
 *
 * @category constants
 */
export default {
  fetch: (request, env) =>
    HttpEffect.toWebHandler(
      Effect.gen(function* () {
        const incoming = yield* HttpServerRequest.HttpServerRequest
        const input = yield* incoming.json
        const reply = env.HISTORY.catalogue(input)
        if (!P.isPromiseLike(reply)) return HttpServerResponse.empty({ status: 502 })
        const answer = yield* Effect.promise(() => reply)
        return yield* HttpServerResponse.json(answer)
      })
    )(request)
} satisfies {
  readonly fetch: F.FunctionN<readonly [request: Request, env: Bindings], ReturnType<typeof globalThis.fetch>>
}
