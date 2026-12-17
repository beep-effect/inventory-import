import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Scope from "effect/Scope"
import type * as HttpClient from "effect/http/HttpClient"

import type { Database as AuthDatabase } from "@alchemy.run/better-auth/Database"
import * as InMemoryPlatform from "@alchemy.run/domain/InMemory"

import type { D1 } from "@beep/d1/D1"

import { AccessModelStoresMemory } from "@inventory/access-domain/AccessModel.memory"
import type { MemberDirectoryD1 } from "@inventory/access-host/MemberDirectoryD1"
import { KnowledgeModelStoresMemory } from "@inventory/knowledge-domain/Knowledge.memory"
import { CatalogStoresD1 } from "@inventory/model-app/CatalogHost"
import { processReceiptKey, workerOn } from "@inventory/model-app/Models"
import { sessionsOver } from "@inventory/model-app/SignIn"
import { throughBinding } from "@inventory/model-app/TestBinding"

import type { settingsLayer } from "../app.ts"

/** Route the typed HTTP client through the model Worker's fetch with the same settings on each request. */
export const modelTransport = Effect.fn("test.modelTransport")(function* (stores: {
  readonly auth: Layer.Layer<AuthDatabase>
  readonly directory: typeof MemberDirectoryD1
  readonly database: ReturnType<typeof D1.layer>
  readonly settings: ReturnType<typeof settingsLayer>
}): Effect.fn.Return<HttpClient.HttpClient, never, Scope.Scope> {
  const modelEnv = yield* stores.settings.pipe(Layer.merge(stores.database), Layer.build)
  const model = yield* workerOn({
    platform: InMemoryPlatform.make().layer,
    catalogStores: CatalogStoresD1,
    accessStores: AccessModelStoresMemory,
    knowledgeStores: KnowledgeModelStoresMemory,
    receipts: processReceiptKey,
    telemetry: Layer.empty,
    sessions: sessionsOver({ auth: stores.auth, directory: stores.directory, secureCookies: false })
  }).pipe(Effect.provideContext(modelEnv), Effect.orDie)
  const scope = yield* Effect.scope
  return throughBinding({ fetch: Effect.provideContext(model.fetch, modelEnv), scope })
})
