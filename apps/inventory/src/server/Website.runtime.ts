/**
 * Builds the inventory website's HTTP router and the services its requests share.
 *
 * @packageDocumentation
 */

import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as F from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

import type { AuthBackgroundTasks } from "@beep/better-auth/Hooks"
import { D1 } from "@beep/d1/D1"

import { AccessLive } from "@inventory/access-host/Host"
import { SessionIdentityLive } from "@inventory/access-host/SessionIdentity"
import { SessionLookupLive } from "@inventory/access-host/SessionLookup"
import { signIn } from "@inventory/access-host/SignIn"
import { Invariant } from "@inventory/kernel/Invariant"

import { AddressLimit, CounterFailed } from "./AddressLimit.service.ts"
import { makeApp, toTracedServe } from "./App.layer.ts"
import { Models, inMemoryHost } from "./Models.service.ts"
import { RequestTelemetry } from "./RequestTelemetry.service.ts"
import { collector } from "./Telemetry.layer.ts"

/** Builds one request handler per set of Worker bindings and background-task handlers.
 *
 * @category constructors
 */
export const website = F.memoize(
  ({
    env,
    waitUntil,
    afterAnswer
  }: {
    readonly env: Env
    readonly waitUntil: AuthBackgroundTasks
    readonly afterAnswer: (work: Effect.Effect<void>) => Effect.Effect<void>
  }) => {
    const settings = ConfigProvider.layer(ConfigProvider.fromUnknown(env))

    // Deployed Workers reach the model through its binding. Plain Vite development runs
    // the model in memory and keeps its pending work alive after the response.
    const { models, settled } = O.match(O.fromUndefinedOr(env.MODEL), {
      onSome: (binding) => ({ models: Models.overBinding(binding), settled: Effect.void }),
      onNone: () =>
        import.meta.env.DEV
          ? inMemoryHost()
          : {
              models: Layer.effect(
                Models,
                Effect.die(
                  Invariant.make({ message: "The site's Worker has no binding to the model's Worker (MODEL)." })
                )
              ),
              settled: Effect.void
            }
    })

    const database = D1.layer({ db: env.DB })
    // The ordinary D1 site never loads the PostgreSQL driver or SCIM plugin. A trial loads them when the app builds
    // its request services, after Cloudflare has started the Worker.
    const trial = O.map(O.fromUndefinedOr(env.AUTH_DATABASE), (hyperdrive) =>
      Effect.map(
        Effect.promise(() => import("./AuthTrial.layer.ts")),
        ({ trialSite }) => trialSite({ bindings: env, hyperdrive })
      )
    )
    const auth = O.match(trial, {
      onNone: () =>
        signIn({
          database: env.DB,
          production: import.meta.env.PROD,
          backgroundTasks: O.some(waitUntil),
          rateLimit: true,
          signInCodes: O.none()
        }),
      onSome: (site) => Layer.unwrap(Effect.map(site, ({ auth }) => auth))
    })

    const app = makeApp({
      access: (build) =>
        O.match(trial, {
          onNone: () => AccessLive(build),
          onSome: (site) => Layer.unwrap(Effect.map(site, ({ access }) => access(build)))
        }),
      database,
      identity: SessionIdentityLive,
      auth,
      production: import.meta.env.PROD,
      docs: import.meta.env.DEV,
      // The coarse limit in front of sign-in and the model, on the rate-limit binding (30 a minute for each address).
      // The binding answers with the platform's promise: taken in here, and a failure of it lets the request on.
      limit: AddressLimit.counting((key) =>
        Effect.tryPromise({
          try: () => env.ABUSE_LIMIT.limit({ key }),
          catch: (cause) => CounterFailed.make({ cause })
        }).pipe(Effect.map((counted) => counted.success))
      ),
      // The one place the Worker's fetch is chosen: the collector's exporters and the browser's batches go through it.
      http: FetchHttpClient.layer,
      models,
      // The one session lookup, which the identity reads too: here for the forwarding route and the models in memory.
      sessions: SessionLookupLive
    }).pipe(Layer.provide(settings))

    return toTracedServe({
      app,
      telemetry: RequestTelemetry.layer.pipe(
        Layer.provide(collector({ production: import.meta.env.PROD })),
        Layer.provide(FetchHttpClient.layer),
        Layer.provide(settings)
      ),
      afterAnswer: (work) => afterAnswer(Effect.all([work, settled], { concurrency: 2, discard: true }))
    })
  }
)
