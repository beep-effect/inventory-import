/**
 * A loopback HTTP server owned by the scope of a browser trial.
 *
 * @packageDocumentation
 */

import * as NodeHttpServer from "@effect/platform-node/NodeHttpServer"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as Scope from "effect/Scope"
import * as HttpServer from "effect/http/HttpServer"
import type * as HttpServerError from "effect/http/HttpServerError"
import type * as HttpServerRequest from "effect/http/HttpServerRequest"
import type * as HttpServerResponse from "effect/http/HttpServerResponse"

/** Bind an ephemeral port and close its connections when the fixture exits. */
export const originFor = Effect.fn("Loopback.originFor")(function* (
  response: Effect.Effect<HttpServerResponse.HttpServerResponse, never, HttpServerRequest.HttpServerRequest>
): Effect.fn.Return<string, HttpServerError.ServeError, Scope.Scope> {
  const server = yield* Layer.build(NodeHttpServer.layerTest)
  yield* HttpServer.serveEffect()(response).pipe(Effect.provideContext(server))
  return yield* HttpServer.addressFormattedWith(Effect.succeed).pipe(Effect.provideContext(server))
})
