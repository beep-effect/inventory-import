/**
 * Only a bearer credential establishes who sent a request.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"
import type * as HttpServerRequest from "effect/http/HttpServerRequest"

import { IngestApi } from "@beep/agent-record-model/IngestApi"

import type { IngestBindings } from "../Bucket.service.ts"
import { bucketLayer } from "../Bucket.service.ts"
import type { WriterTokensShape } from "../WriterTokens.service.ts"
import { WriterTokens } from "../WriterTokens.service.ts"

const bearer = (
  request: HttpServerRequest.HttpServerRequest
): Effect.Effect<Redacted.Redacted<string>, HttpApiError.Unauthorized> => {
  const value = O.fromNullishOr(request.headers.authorization)
  return O.isSome(value) && /^Bearer [^\s]+$/.test(value.value)
    ? Effect.succeed(Redacted.make(Str.slice(7)(value.value)))
    : Effect.fail(HttpApiError.Unauthorized.make({}))
}

const group = HttpApiBuilder.group(IngestApi, "ingest", (handlers) =>
  Effect.map(WriterTokens, (store: WriterTokensShape) =>
    handlers
      .handle("issue", ({ payload, request }) =>
        bearer(request).pipe(Effect.flatMap((credential) => store.issue({ credential, enrollment: payload })))
      )
      .handle("revoke", ({ params, request }) =>
        bearer(request).pipe(Effect.flatMap((credential) => store.revoke({ credential, digest: params.digest })))
      )
      .handle("append", ({ params, query, payload, request }) =>
        bearer(request).pipe(
          Effect.flatMap((credential) =>
            store.append({ credential, run: params.run, file: query.file, bytes: payload })
          )
        )
      )
      .handle("denyErase", ({ request }) =>
        bearer(request).pipe(
          Effect.flatMap(store.identify),
          Effect.andThen(Effect.fail(HttpApiError.Forbidden.make({})))
        )
      )
  )
)

const app = (env: IngestBindings) =>
  HttpRouter.toWebHandler(
    HttpApiBuilder.layer(IngestApi).pipe(
      Layer.provide(group),
      Layer.provide(bucketLayer(env)),
      Layer.provide(HttpServer.layerServices)
    ),
    { disableLogger: true }
  )

/** Fetch owns the handler's scope until its response has been encoded. */
export default {
  fetch: dual(2, (request: Request, env: IngestBindings): Promise<Response> =>
    Effect.runPromise(
      Effect.acquireUseRelease(
        Effect.sync(() => app(env)),
        (server) => Effect.promise(() => server.handler(request)),
        (server) => Effect.promise(() => server.dispose())
      )
    )
  )
}
