/**
 * Services shared by the model Worker's HTTP API and confirm-plan sweep.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import { Drizzle } from "@alchemy.run/better-auth/Drizzle"
import { WorkerEnvironment } from "@alchemy.run/cloudflare"

import { trialDirectory } from "@inventory/access-host/DirectoryHandoff"
import { MemberDirectoryD1 } from "@inventory/access-host/MemberDirectoryD1"
import { trialAdapterOptions, trialConnection, trialDatabase } from "@inventory/access-host/TrialPostgres"
import { Invariant } from "@inventory/kernel/Invariant"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup } from "@inventory/kernel/SessionLookup"

import { boundDatabase } from "./Bindings.rules.ts"
import { CatalogStoresD1 } from "./Catalog.host.ts"
import { modelD1 } from "./Database.layer.ts"
import { modelsOn } from "./Models.host.ts"
import { authDatabaseOver, secureCookiesSetting, sessionsOver } from "./SignIn.layer.ts"
import { ModelLogging, ModelObservability } from "./Telemetry.layer.ts"

/**
 * The directory and the Catalog's stores, confirm plans among them, capture one deferred client; the sweep reads the
 * same stores the models write. Better Auth creates its Drizzle connection from the same binding for each execution.
 *
 * @category constructors
 */
export const modelServices = <A, E, R>(platform: Layer.Layer<A, E, R>) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const env = yield* WorkerEnvironment
      const secureCookies = yield* secureCookiesSetting
      const database = boundDatabase(env)
      const sql = modelD1(database)
      const sessions = Layer.effect(
        SessionLookup,
        Effect.gen(function* () {
          const primaryContext = yield* Layer.build(
            sessionsOver({
              auth: authDatabaseOver(database),
              directory: MemberDirectoryD1,
              secureCookies
            })
          )
          const primary = Context.get(primaryContext, SessionLookup)
          const connection = trialConnection(
            Effect.suspend(() => {
              const binding = env["AUTH_DATABASE"]
              return P.hasProperty(binding, "connectionString") && P.isString(binding.connectionString)
                ? Effect.succeed(binding.connectionString)
                : Effect.die(Invariant.make({ message: "The authentication trial has no PostgreSQL connection." }))
            })
          )
          const integratedContext = yield* Layer.build(
            sessionsOver({
              auth: Drizzle(Effect.map(connection, trialDatabase), trialAdapterOptions),
              directory: trialDirectory(connection),
              secureCookies
            })
          )
          const integrated = Context.get(integratedContext, SessionLookup)
          const current = () => (O.isSome(R.get(env, "AUTH_DATABASE")) ? integrated : primary)
          const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")((headers) =>
            current().verdictOf(headers)
          )
          const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")((member) =>
            current().memberNow(member)
          )
          return SessionLookup.of({ verdictOf, memberNow })
        })
      ).pipe(Layer.provide(ModelLogging))
      const models = modelsOn({ platform, sessions, catalogStores: CatalogStoresD1 })
      return Layer.mergeAll(models, CatalogStoresD1, ModelObservability).pipe(Layer.provide(sql))
    })
  )
