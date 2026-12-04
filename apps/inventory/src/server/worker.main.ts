/**
 * Cloudflare Worker entry: the app (App.layer.ts) on the D1 binding, with every setting and secret read through one
 * ConfigProvider built from this Worker's `env` (wrangler.jsonc `vars` and `.dev.vars` locally, the stack's `env`
 * deployed). Nothing else reads `env`; bindings such as `DB` are passed here and nowhere else. Tracing that leaves
 * the Worker (RequestTelemetry.service.ts) is built per request and finished under `waitUntil` after the answer. This file is
 * the one place an Effect is run: the platform asks for a promise of each answer, and `waitUntil` takes a promise of
 * the work after it.
 *
 * @packageDocumentation
 */

import { env, waitUntil } from "cloudflare:workers"

import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as FetchHttpClient from "effect/http/FetchHttpClient"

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

const settings = ConfigProvider.layer(ConfigProvider.fromUnknown(env))

// Where the app's models run (Models.ts): in the model's Worker over the service binding the stack declares, under
// `bun run dev`, `bun run beep infra dev` and deployed; in this Worker's memory under plain Vite
// (`bun run --cwd apps/inventory dev`), where Vite runs this Worker alone and wrangler.jsonc declares no binding. A production build with no binding is a fault of the stack: nothing is served.
// In memory, `settled` is the platform's background work a request started (`inMemoryHost`), handed to `waitUntil`
// after each answer so the request lives until it is done; elsewhere it is done at once.
const { models, settled } = O.match(O.fromUndefinedOr(env.MODEL), {
  onSome: (binding) => ({ models: Models.overBinding(binding), settled: Effect.void }),
  onNone: () =>
    import.meta.env.DEV
      ? inMemoryHost()
      : {
          models: Layer.effect(
            Models,
            Effect.die(Invariant.make({ message: "The site's Worker has no binding to the model's Worker (MODEL)." }))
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

const { serve } = toTracedServe({
  app,
  telemetry: RequestTelemetry.layer.pipe(
    Layer.provide(collector({ production: import.meta.env.PROD })),
    Layer.provide(FetchHttpClient.layer),
    Layer.provide(settings)
  ),
  afterAnswer: (work) =>
    Effect.sync(() => waitUntil(Effect.all([work, settled], { concurrency: 2, discard: true }).pipe(Effect.runPromise)))
})

/** The Worker's request handler: every /api/* request, with the API's security headers on the way out. */
export default { fetch: (request) => Effect.runPromise(serve(request)) } satisfies ExportedHandler<Env>
