/**
 * The model's Worker as it is put together, apart from the platform it runs on: every model it hosts, the Worker's
 * own session in front of each, and the Worker's answer built from them. The Worker gives it Cloudflare's Durable
 * Objects and the one session lookup over its D1 binding (`ModelWorker.main.ts`), and its test gives it `Domain.InMemory`
 * and the same lookup over stores in memory (`sessionsOver`, `SignIn.layer.ts`), so the test calls the Worker's own
 * composition and not one put together beside it: only the platform and the stores differ, and what the Worker reads
 * from its bindings is the harness test's (`apps/inventory/test/stack`). The one thing not to break: every model of
 * the Worker is provided the one platform it is given, so they share one platform and one workflow engine
 * (`@alchemy.run/domain/src/Cloudflare/index.ts`, `layerDurableObjects`), and the session in front of them is the
 * Worker's (`Session.layer.ts`), never one a caller chooses.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"

import type { SessionLookup } from "@inventory/kernel/SessionLookup"

import type { HostedApis } from "./Model.route.ts"
import { routeByModel } from "./Model.route.ts"
import { UsageSession } from "./Session.layer.ts"
import { UsageHosted, usageServed } from "./Usage.host.ts"

/**
 * Every model of the Worker on `platform`, with the Worker's session in front of each, every session and every guarded
 * read judged by `sessions`, the one session lookup: the usage model now, the catalog's at move 3 and the access
 * model's at move 6, each on this same platform. This is what the Worker exports apart from its platform, so a test
 * builds it whole on the memory host.
 */
export const modelsOn = <A, E, R, E2, R2>(host: {
  readonly platform: Layer.Layer<A, E, R>
  readonly sessions: Layer.Layer<SessionLookup, E2, R2>
}) => Layer.mergeAll(UsageSession, UsageHosted).pipe(Layer.provide(Layer.merge(host.platform, host.sessions)))

/**
 * What the Worker answers: its `fetch`, with each model it hosts at that model's two addresses (`Model.route.ts`): the
 * usage model now, the catalog's joining as one more entry once it is hosted (move 3). Resolved once, when the Worker
 * starts, on the services `modelsOn` provides.
 */
export const modelsWorker = Effect.gen(function* () {
  const hosted: HostedApis = { usage: yield* usageServed }
  return { fetch: routeByModel(hosted) }
})

/**
 * The Worker's answer on its host's `platform` and `sessions`, with its `telemetry` exporter: what
 * `Effect.provide(Layer.merge(modelsOn(host), telemetry))` does, the library's own form
 * (`DomainCloudflare.layerDurableObjects`'s example), written out: the models and the exporter built in a scope of the
 * Worker's start, and its `fetch` given their services. The type-check reserves `Effect.provide` with a Layer for an
 * entry point it cannot tell this is. The exporter is the Worker's (`Telemetry.layer.ts`), or none in a test, which records
 * its spans with a tracer of its own.
 */
export const workerOn = <A, E, R, E2, R2, E3, R3>(host: {
  readonly platform: Layer.Layer<A, E, R>
  readonly sessions: Layer.Layer<SessionLookup, E2, R2>
  readonly telemetry: Layer.Layer<never, E3, R3>
}) =>
  Layer.merge(modelsOn(host), host.telemetry).pipe(
    Layer.build,
    Effect.flatMap((services) => Effect.provideContext(modelsWorker, services)),
    Effect.scoped
  )
