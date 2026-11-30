/**
 * The usage model's Apis in process, for a fast test of a call that moved to the model (tests-10): the model hosted in
 * memory, and a client of either Api that acts as one member, named by the test, with no workerd, no HTTP, no header
 * and no in-memory twin of a store. It is the model's own session, given the member outright, so what it tests is the
 * model's rules: who may take a call and whose count it is (decision 31: the moved calls are tested on the model's
 * Api). The one thing not to break: the session is the only way a member reaches the model here, so a client built
 * without it does not type-check (`layerClientInProcess` needs every middleware's service, and its client half).
 *
 * What stays HTTP stays on the site Worker's in-memory app (`apps/inventory/test/server/support/app.ts`): the uploads,
 * the import's table, sign-in, the session, the status, the table assistant's view, `SameOrigin` and the address limit.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import type * as RpcMiddleware from "effect/rpc/RpcMiddleware"

import * as InMemory from "@alchemy.run/domain/InMemory"

import type { Actor } from "@inventory/usage-domain/Actor/Actor.context"
import { CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
import { Session, SessionSaidPerCall } from "@inventory/usage-domain/Actor/Session.middleware"
import { AllowanceTodayLive } from "@inventory/usage-domain/Allowance/AllowanceToday.view"
import { Usage } from "@inventory/usage-domain/Usage.model"

import { EveryoneStillIn } from "./session.ts"

/** Both halves of the model's session, which a client here is given and so no longer needs. */
type Halves = Session | RpcMiddleware.ForClient<Session>

/**
 * What a session given outright says of itself in its log lines. It is a string the Layer carries when it runs, so
 * it is still in a bundle after minifying, where the site's production identity check finds it
 * (apps/inventory/src/build/ProductionIdentity.rules.ts); the same words are in the catalog model's `sessionAs`.
 */
const givenByATest = "session given by a test, with no sign-in"

/** The model's session as one member: every call it serves is theirs, and the client's half adds nothing. */
export const sessionOf = (actor: Actor) =>
  Layer.merge(
    Layer.succeed(Session, (effect) =>
      Effect.provideService(effect, CurrentActor, actor).pipe(Effect.annotateLogs("session", givenByATest))
    ),
    SessionSaidPerCall
  )

/**
 * The usage model on a memory host that stamps each call from the test's clock. Its view validates against a member
 * record that holds everyone. Built once per test; every client reaches it.
 */
export const usageInMemory = Effect.clockWith((clock) =>
  Effect.succeed(
    Usage.layer(AllowanceTodayLive).pipe(
      Layer.provide(InMemory.make({ now: () => clock.currentTimeMillisUnsafe() }).layer),
      Layer.provide(EveryoneStillIn)
    )
  )
)

/**
 * A client of `api` (`UsageServerApi`, `UsageMemberApi`) in process, acting as `actor`: what it still needs is the
 * hosted model (`usageInMemory`), and nothing of the session.
 */
export const inProcess: {
  (
    actor: Actor
  ): <ROut, RIn>(api: {
    readonly layerClientInProcess: Layer.Layer<ROut, never, RIn>
  }) => Layer.Layer<ROut, never, Exclude<RIn, Halves>>
  <ROut, RIn>(
    api: { readonly layerClientInProcess: Layer.Layer<ROut, never, RIn> },
    actor: Actor
  ): Layer.Layer<ROut, never, Exclude<RIn, Halves>>
} = dual(2, <ROut, RIn>(api: { readonly layerClientInProcess: Layer.Layer<ROut, never, RIn> }, actor: Actor) =>
  api.layerClientInProcess.pipe(Layer.provide(sessionOf(actor)))
)
