import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Scope from "effect/Scope"
import * as HttpClient from "effect/http/HttpClient"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import * as InMemoryPlatform from "@alchemy.run/domain/InMemory"

import type { D1 } from "@beep/d1/D1"

import type { MemberDirectoryD1 } from "@inventory/access-host/MemberDirectoryD1"
import { CatalogStoresD1 } from "@inventory/model-app/CatalogHost"
import { workerOn } from "@inventory/model-app/Models"
import type { authDatabaseOver } from "@inventory/model-app/SignIn"
import { sessionsOver } from "@inventory/model-app/SignIn"

import type { settingsLayer } from "../app.ts"

/** Route the typed HTTP client through the model Worker's fetch with the same settings on each request. */
export const modelTransport = Effect.fn("test.modelTransport")(function* (stores: {
  readonly auth: ReturnType<typeof authDatabaseOver>
  readonly directory: typeof MemberDirectoryD1
  readonly database: ReturnType<typeof D1.layer>
  readonly settings: ReturnType<typeof settingsLayer>
}): Effect.fn.Return<HttpClient.HttpClient, never, Scope.Scope> {
  const modelEnv = yield* Layer.build(Layer.merge(stores.settings, stores.database))
  const model = yield* workerOn({
    platform: InMemoryPlatform.make().layer,
    catalogStores: CatalogStoresD1,
    telemetry: Layer.empty,
    sessions: sessionsOver({ auth: stores.auth, directory: stores.directory, secureCookies: false })
  }).pipe(Effect.provideContext(modelEnv), Effect.orDie)
  const scope = yield* Effect.scope
  return HttpClient.make((request) =>
    model.fetch.pipe(
      Effect.provideContext(modelEnv),
      Effect.provideService(HttpServerRequest.HttpServerRequest, HttpServerRequest.fromClientRequest(request)),
      Effect.provideServiceEffect(Scope.Scope, Scope.fork(scope)),
      Effect.map((response) => HttpServerResponse.toClientResponse(response, { request })),
      Effect.orDie
    )
  )
})
