/**
 * The server half of the usage model's `Session` middleware, and of the catalog's (`CatalogSession`, host-14): who a
 * call acts as, from the one session lookup (the
 * kernel's `SessionLookup`, implemented once in the access context's host: Benjamin, 2026-11-26, "A port in the
 * kernel"), whose Better Auth on this Worker is Alchemy's package (`SignIn.layer.ts`, `sessionsOver`; "Model's Worker only", the same
 * day). Nothing here names how the lookup reads a session, so the site's Worker, which runs the models in memory under
 * plain Vite, puts this same session in front of them over its own lookup (`apps/inventory/src/server/Models.service.ts`).
 * A call is judged on its own headers: the session cookie names the member, and the page's member header, which the
 * site's Worker forwards with it, can only refuse. The verdict's end is set as the call's expiry, so a pushed read is
 * judged again within a minute at most, and never past the session's end ("One minute at most", the same day); a
 * command and a one-off read are judged on every call, so the expiry does nothing for them.
 *
 * **Gotchas**
 *
 * The one thing not to break: nothing here names who acts from a header or a payload. The member comes from the
 * session, and every span and log line inside the call carries the member's ids and role, never a name or an email.
 * One header narrows the member and names nobody: on the catalog's server Api alone, which only the site's Worker
 * reaches, the site may name one of the server's own agents acting for the member (`ActingAgent`), and the session
 * then puts that agent's run, as the model declares it, on the member it found (`asCatalogServerCall`).
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Headers from "effect/http/Headers"

import * as Domain from "@alchemy.run/domain"

import * as Span from "@beep/observability/Span"

import * as CatalogActor from "@inventory/catalog-domain/Actor/Actor.context"
import * as CatalogSessionMiddleware from "@inventory/catalog-domain/Actor/Session.middleware"
import { ActingAgent, actingAgentHeader } from "@inventory/catalog-domain/Actor/values/ActingAgent.value"
import { asSuggester } from "@inventory/catalog-domain/Suggestion/Suggestions.handler"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"
import { SessionLookup, SessionVerdict } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { Actor, CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
import { Session } from "@inventory/usage-domain/Actor/Session.middleware"

/**
 * The verdict on a call's headers, its end set as the call's expiry: a pushed read is closed at `until` and judged
 * again, so a session that ends, or a member removed from the organization, is noticed within a minute. A command and
 * a one-off read have no expiry, and setting it does nothing for them.
 *
 * @category programs
 */
export const verdictOn = Effect.fn("Usage.verdictOn")(function* (
  headers: Headers.Headers
): Effect.fn.Return<SessionVerdict, NotSignedIn | StorageUnavailable, SessionLookup> {
  const sessions = yield* SessionLookup
  const verdict = yield* sessions.verdictOf(headers)
  yield* Domain.setExpiry(verdict.until.pipe(DateTime.toEpochMillis))
  return verdict
})

/**
 * `self` run as the member the session on `headers` acts as: the verdict, its end as the call's expiry, then the
 * member's ids and role as the usage model's `CurrentActor`, and those ids and the role, never a name or an email, on
 * the call's span and on every span and log line inside it. A call with no session, or from a page opened for
 * somebody else, is refused `NotSignedIn` with the lookup's sentence before `self` runs.
 *
 * @category combinators
 */
export const asSessionMember: {
  /**
   * Data-last. Apply the request headers in a pipeline.
   *
   * **Example** (Refusing a signed-out usage call)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Headers from "effect/http/Headers"
   * import { SessionLookup } from "@inventory/kernel/SessionLookup"
   * import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
   * import { asSessionMember } from "./Session.layer.ts"
   *
   * const refusal = NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
   * const lookup = SessionLookup.of({
   *   verdictOf: Effect.fn("SessionLookup.verdictOf")(() => Effect.fail(refusal)),
   *   memberNow: Effect.fn("SessionLookup.memberNow")(() => Effect.succeedNone)
   * })
   * const operation = Effect.succeed("allowed").pipe(asSessionMember(Headers.empty))
   * const failure = await Effect.runPromise(operation.pipe(Effect.provideService(SessionLookup, lookup), Effect.flip))
   * failure._tag // => "NotSignedIn"
   * ```
   */
  (
    headers: Headers.Headers
  ): <A, E, R>(
    self: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E | NotSignedIn | StorageUnavailable, Exclude<R, CurrentActor> | SessionLookup>
  /**
   * Data-first. Pass the operation before the request headers.
   *
   * **Example** (Propagating a failed session read on a usage call)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Headers from "effect/http/Headers"
   * import { SessionLookup } from "@inventory/kernel/SessionLookup"
   * import { StorageUnavailable } from "@inventory/kernel/Storage"
   * import { asSessionMember } from "./Session.layer.ts"
   *
   * const refusal = StorageUnavailable.make({ during: "Read" })
   * const lookup = SessionLookup.of({
   *   verdictOf: Effect.fn("SessionLookup.verdictOf")(() => Effect.fail(refusal)),
   *   memberNow: Effect.fn("SessionLookup.memberNow")(() => Effect.succeedNone)
   * })
   * const operation = asSessionMember(Effect.succeed("allowed"), Headers.empty)
   * const failure = await Effect.runPromise(operation.pipe(Effect.provideService(SessionLookup, lookup), Effect.flip))
   * failure._tag // => "StorageUnavailable"
   * ```
   */
  <A, E, R>(
    self: Effect.Effect<A, E, R>,
    headers: Headers.Headers
  ): Effect.Effect<A, E | NotSignedIn | StorageUnavailable, Exclude<R, CurrentActor> | SessionLookup>
} = dual(
  2,
  Effect.fn("Usage.Session")(function* <A, E, R>(
    self: Effect.Effect<A, E, R>,
    headers: Headers.Headers
  ): Effect.fn.Return<A, E | NotSignedIn | StorageUnavailable, SessionLookup | Exclude<R, CurrentActor>> {
    const verdict = yield* verdictOn(headers)
    const who = SessionVerdict.annotations(verdict)
    yield* Span.note(who)
    return yield* self.pipe(
      Effect.provideService(
        CurrentActor,
        Actor.make({
          organizationId: verdict.member.organizationId,
          memberId: verdict.member.id,
          role: verdict.member.role
        })
      ),
      Span.under(who),
      Span.logAnnotations(who)
    )
  })
)

/**
 * `Session` over `SessionLookup`: each call run `asSessionMember` of its own headers, so nothing is taken or read for
 * a call the lookup refuses.
 *
 * @category layers
 */
export const UsageSession = Layer.effect(
  Session,
  Effect.gen(function* () {
    const sessions = yield* SessionLookup
    return Session.of((effect, { headers }) =>
      asSessionMember(effect, headers).pipe(Effect.provideService(SessionLookup, sessions))
    )
  })
)

/**
 * `self` run as the member the session on `headers` acts as, for the catalog's model: the same verdict and expiry as
 * `asSessionMember`, the member's ids, name, and role as the catalog's `CurrentActor`, with no agent, since a call to the
 * model's Worker is a person's own (a tool call acting for them is decision 50, open). A call with no session, or from
 * a page opened for somebody else, is refused `NotSignedIn` with the lookup's sentence before `self` runs.
 *
 * @category combinators
 */
export const asCatalogMember: {
  /**
   * Data-last. Apply the request headers in a pipeline.
   *
   * **Example** (Refusing a signed-out catalog member call)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Headers from "effect/http/Headers"
   * import { SessionLookup } from "@inventory/kernel/SessionLookup"
   * import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
   * import { asCatalogMember } from "./Session.layer.ts"
   *
   * const refusal = NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
   * const lookup = SessionLookup.of({
   *   verdictOf: Effect.fn("SessionLookup.verdictOf")(() => Effect.fail(refusal)),
   *   memberNow: Effect.fn("SessionLookup.memberNow")(() => Effect.succeedNone)
   * })
   * const operation = Effect.succeed("allowed").pipe(asCatalogMember(Headers.empty))
   * const failure = await Effect.runPromise(operation.pipe(Effect.provideService(SessionLookup, lookup), Effect.flip))
   * failure._tag // => "NotSignedIn"
   * ```
   */
  (
    headers: Headers.Headers
  ): <A, E, R>(
    self: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E | NotSignedIn | StorageUnavailable, Exclude<R, CatalogActor.CurrentActor> | SessionLookup>
  /**
   * Data-first. Pass the operation before the request headers.
   *
   * **Example** (Propagating a failed session read on a catalog member call)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Headers from "effect/http/Headers"
   * import { SessionLookup } from "@inventory/kernel/SessionLookup"
   * import { StorageUnavailable } from "@inventory/kernel/Storage"
   * import { asCatalogMember } from "./Session.layer.ts"
   *
   * const refusal = StorageUnavailable.make({ during: "Read" })
   * const lookup = SessionLookup.of({
   *   verdictOf: Effect.fn("SessionLookup.verdictOf")(() => Effect.fail(refusal)),
   *   memberNow: Effect.fn("SessionLookup.memberNow")(() => Effect.succeedNone)
   * })
   * const operation = asCatalogMember(Effect.succeed("allowed"), Headers.empty)
   * const failure = await Effect.runPromise(operation.pipe(Effect.provideService(SessionLookup, lookup), Effect.flip))
   * failure._tag // => "StorageUnavailable"
   * ```
   */
  <A, E, R>(
    self: Effect.Effect<A, E, R>,
    headers: Headers.Headers
  ): Effect.Effect<A, E | NotSignedIn | StorageUnavailable, Exclude<R, CatalogActor.CurrentActor> | SessionLookup>
} = dual(
  2,
  Effect.fn("Catalog.Session")(function* <A, E, R>(
    self: Effect.Effect<A, E, R>,
    headers: Headers.Headers
  ): Effect.fn.Return<A, E | NotSignedIn | StorageUnavailable, SessionLookup | Exclude<R, CatalogActor.CurrentActor>> {
    const verdict = yield* verdictOn(headers)
    const who = SessionVerdict.annotations(verdict)
    yield* Span.note(who)
    return yield* self.pipe(
      Effect.provideService(
        CatalogActor.CurrentActor,
        CatalogActor.Actor.make({
          organizationId: verdict.member.organizationId,
          memberId: verdict.member.id,
          name: verdict.member.name,
          role: verdict.member.role,
          agent: O.none()
        })
      ),
      Span.under(who),
      Span.logAnnotations(who)
    )
  })
)

/**
 * The catalog's `Session` over `SessionLookup`: each call run `asCatalogMember` of its own headers, judged as a usage
 * call is, by the one lookup.
 *
 * @category layers
 */
export const CatalogSession = Layer.effect(
  CatalogSessionMiddleware.Session,
  Effect.gen(function* () {
    const sessions = yield* SessionLookup
    return CatalogSessionMiddleware.Session.of((effect, { headers }) =>
      asCatalogMember(effect, headers).pipe(Effect.provideService(SessionLookup, sessions))
    )
  })
)

/**
 * `self` run as `asCatalogMember` runs it, for a call to the catalog's server Api: when the site's Worker names one of
 * the server's agents in `actingAgentHeader`, the member the session found acts with that agent's run in their
 * `CurrentActor` (`Suggestions`: `asSuggester`), so the command's `decide` holds the agent to its cap and its event
 * names it. With no header the member acts alone. A header that names no agent of the server is a defect of the
 * site's own code, never a refusal a person reads.
 *
 * @category combinators
 */
export const asCatalogServerCall: {
  /**
   * Data-last. Apply the request headers in a pipeline.
   *
   * **Example** (Refusing a signed-out catalog server call)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Headers from "effect/http/Headers"
   * import { SessionLookup } from "@inventory/kernel/SessionLookup"
   * import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
   * import { asCatalogServerCall } from "./Session.layer.ts"
   *
   * const refusal = NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
   * const lookup = SessionLookup.of({
   *   verdictOf: Effect.fn("SessionLookup.verdictOf")(() => Effect.fail(refusal)),
   *   memberNow: Effect.fn("SessionLookup.memberNow")(() => Effect.succeedNone)
   * })
   * const operation = Effect.succeed("allowed").pipe(asCatalogServerCall(Headers.empty))
   * const failure = await Effect.runPromise(operation.pipe(Effect.provideService(SessionLookup, lookup), Effect.flip))
   * failure._tag // => "NotSignedIn"
   * ```
   */
  (
    headers: Headers.Headers
  ): <A, E, R>(
    self: Effect.Effect<A, E, R>
  ) => Effect.Effect<A, E | NotSignedIn | StorageUnavailable, Exclude<R, CatalogActor.CurrentActor> | SessionLookup>
  /**
   * Data-first. Pass the operation before the request headers.
   *
   * **Example** (Propagating a failed session read on a catalog server call)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Headers from "effect/http/Headers"
   * import { SessionLookup } from "@inventory/kernel/SessionLookup"
   * import { StorageUnavailable } from "@inventory/kernel/Storage"
   * import { asCatalogServerCall } from "./Session.layer.ts"
   *
   * const refusal = StorageUnavailable.make({ during: "Read" })
   * const lookup = SessionLookup.of({
   *   verdictOf: Effect.fn("SessionLookup.verdictOf")(() => Effect.fail(refusal)),
   *   memberNow: Effect.fn("SessionLookup.memberNow")(() => Effect.succeedNone)
   * })
   * const operation = asCatalogServerCall(Effect.succeed("allowed"), Headers.empty)
   * const failure = await Effect.runPromise(operation.pipe(Effect.provideService(SessionLookup, lookup), Effect.flip))
   * failure._tag // => "StorageUnavailable"
   * ```
   */
  <A, E, R>(
    self: Effect.Effect<A, E, R>,
    headers: Headers.Headers
  ): Effect.Effect<A, E | NotSignedIn | StorageUnavailable, Exclude<R, CatalogActor.CurrentActor> | SessionLookup>
} = dual(
  2,
  Effect.fn("Catalog.ServerSession")(function* <A, E, R>(
    self: Effect.Effect<A, E, R>,
    headers: Headers.Headers
  ): Effect.fn.Return<A, E | NotSignedIn | StorageUnavailable, SessionLookup | Exclude<R, CatalogActor.CurrentActor>> {
    const named = Headers.get(headers, actingAgentHeader)
    if (O.isNone(named)) return yield* asCatalogMember(self, headers)
    const agent = yield* S.decodeUnknownEffect(ActingAgent)(named.value).pipe(
      Effect.catchTag("SchemaError", () =>
        Effect.die(Invariant.make({ message: "A call to the catalog's server Api named an agent the server has not" }))
      )
    )
    const acting = (actor: CatalogActor.Actor): CatalogActor.Actor =>
      ActingAgent.match(agent, { Suggestions: () => asSuggester(actor) })
    return yield* asCatalogMember(Effect.updateService(self, CatalogActor.CurrentActor, acting), headers)
  })
)

/**
 * The catalog's `Session` for its server Api: each call run `asCatalogServerCall` of its own headers, so the site's
 * Worker may name the agent acting for the member. The member Api keeps `CatalogSession`, which reads no agent, so a
 * page never names one.
 *
 * @category layers
 */
export const CatalogServerSession = Layer.effect(
  CatalogSessionMiddleware.Session,
  Effect.gen(function* () {
    const sessions = yield* SessionLookup
    return CatalogSessionMiddleware.Session.of((effect, { headers }) =>
      asCatalogServerCall(effect, headers).pipe(Effect.provideService(SessionLookup, sessions))
    )
  })
)
