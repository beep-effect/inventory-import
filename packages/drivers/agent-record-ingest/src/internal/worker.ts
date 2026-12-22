/**
 * Only a bearer credential establishes who sent a request.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual, memoize } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as HttpApiError from "effect/http-api/HttpApiError"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServer from "effect/http/HttpServer"
import type * as HttpServerRequest from "effect/http/HttpServerRequest"

import { IngestApi } from "@beep/agent-record-model/IngestApi"

import type { IngestBindings } from "./bucket.ts"
import { bucketLayer } from "./bucket.ts"
import { eraseHandlers } from "./erase.ts"
import { loopHandlers } from "./loop.ts"
import type { QuietBindings } from "./quietBucket.ts"
import { quietBucketLayer } from "./quietBucket.ts"
import { QuietWatch } from "./quietWatch.ts"
import { rebuildHandlers } from "./rebuild.ts"
import { witnessHandlers } from "./witness.ts"
import type { WriterTokensShape } from "./writerTokens.ts"
import { WriterTokens } from "./writerTokens.ts"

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
      Layer.provide(eraseHandlers(env)),
      Layer.provide(rebuildHandlers(env)),
      Layer.provide(witnessHandlers(env)),
      Layer.provide(loopHandlers(env)),
      Layer.provide(bucketLayer(env)),
      Layer.provide(HttpServer.layerServices)
    ),
    { disableLogger: true }
  )

// An isolate is given one `env` for its life, so its handler is built at its first request and kept.
const handlerFor = memoize(app)

/**
 * Cloudflare calls `fetch` to handle incoming requests and `scheduled` to check for quiet harnesses at the scheduled
 * time.
 *
 * @see {@link IngestBindings} for the fetch handler
 * @see {@link QuietBindings} for the scheduled handler
 * @category constants
 */
export default {
  scheduled: dual(2, (event: { readonly scheduledTime: number }, env: QuietBindings) =>
    S.decodeEffect(S.DateTimeUtcFromMillis)(event.scheduledTime).pipe(
      Effect.flatMap((scheduledAt) => QuietWatch.use((watch) => watch.check(scheduledAt))),
      Effect.provide(quietBucketLayer(env)),
      Effect.runPromise
    )
  ),
  fetch: dual(2, (request: Request, env: IngestBindings) => handlerFor(env).handler(request))
}
