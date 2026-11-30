/**
 * Services shared by the model Worker's HTTP API and confirm-plan sweep.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import { WorkerEnvironment } from "@alchemy.run/cloudflare"

import { MemberDirectoryD1 } from "@inventory/access-host/MemberDirectoryD1"
import { ConfirmPlanStoreD1 } from "@inventory/catalog-host/ConfirmPlanStoreD1"

import { boundDatabase } from "./Bindings.rules.ts"
import { CatalogStoresD1 } from "./Catalog.host.ts"
import { modelD1 } from "./Database.layer.ts"
import { modelsOn } from "./Models.host.ts"
import { authDatabaseOver, secureCookiesSetting, sessionsOver } from "./SignIn.layer.ts"
import { ModelObservability } from "./Telemetry.layer.ts"

/** The directory and both sets of Catalog stores capture one deferred client. Better Auth takes the raw binding. */
export const modelServices = <A, E, R>(platform: Layer.Layer<A, E, R>) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const env = yield* WorkerEnvironment
      const secureCookies = yield* secureCookiesSetting
      const database = boundDatabase(env)
      const sql = modelD1(database)
      const models = modelsOn({
        platform,
        sessions: sessionsOver({ auth: authDatabaseOver(database), directory: MemberDirectoryD1, secureCookies }),
        catalogStores: CatalogStoresD1
      })
      return Layer.mergeAll(models, ConfirmPlanStoreD1, ModelObservability).pipe(Layer.provide(sql))
    })
  )
