/**
 * Resolves the actor for usage, catalog and access requests through the shared session lookup. The cookie
 * identifies the member. A mismatch with the page-member header or the addressed member of a live read refuses access. Commands and one-off reads check on every call. Live
 * reads recheck within a minute and expire when the session ends.
 *
 * **Gotchas**
 *
 * No caller header supplies a member identity, save one: the agent the site's Worker states to the knowledge model's
 * server Api (`statedCallerHeader`), which no page reaches, and which is never read on a member Api's call. Traces and
 * logs carry IDs and role without names or email addresses.
 *
 * decision: 2026-11-26-shared-session-lookup
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Headers from "effect/http/Headers"
import * as HttpServerRequest from "effect/http/HttpServerRequest"

import * as Domain from "@alchemy.run/domain"

import * as Span from "@beep/observability/Span"

import * as AccessActor from "@inventory/access-domain/Actor/Actor.context"
import * as AdminSessionMiddleware from "@inventory/access-domain/Actor/AdminSession.middleware"
import { CurrentOperator, Operator } from "@inventory/access-domain/Actor/Operator.context"
import { NotAnOperator } from "@inventory/access-domain/Actor/Operator.rejection"
import * as AccessSessionMiddleware from "@inventory/access-domain/Actor/Session.middleware"
import * as RemoveOrganization from "@inventory/access-domain/Organization/commands/RemoveOrganization.command"
import * as CatalogActor from "@inventory/catalog-domain/Actor/Actor.context"
import * as CatalogSessionMiddleware from "@inventory/catalog-domain/Actor/Session.middleware"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { ActingOperator } from "@inventory/kernel/Actor"
import type { AgentRun } from "@inventory/kernel/AgentRun"
import { MemberId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { SessionLookup, SessionVerdict } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import type { KnowledgeCaller } from "@inventory/knowledge-contract/values/KnowledgeCaller.value"
import { StatedCaller, statedCallerHeader } from "@inventory/knowledge-contract/values/StatedCaller.value"
import * as KnowledgeActor from "@inventory/knowledge-domain/Actor/Actor.context"
import { actorOfCaller } from "@inventory/knowledge-domain/Actor/Caller.rules"
import * as KnowledgeSessionMiddleware from "@inventory/knowledge-domain/Actor/Session.middleware"
import { Actor, CurrentActor } from "@inventory/usage-domain/Actor/Actor.context"
import { Session } from "@inventory/usage-domain/Actor/Session.middleware"

import { HostedModel, addressedMemberHeader } from "./HostedModel.schema.ts"
import { $I } from "./internal/identity.ts"

const AddressedMember = Context.Reference<
  O.Option<{ readonly id: string; readonly reportingRequest: HttpServerRequest.HttpServerRequest }>
>($I.id("AddressedMember"), { defaultValue: O.none })

/**
 * Whether the call came through a member Api's address, which a page reaches: a call's own message headers can say
 * anything there, so nothing on it is read as a stated caller.
 */
const ServedToMembers = Context.Reference<boolean>($I.id("ServedToMembers"), { defaultValue: () => false })

/**
 * Run a member API request with the model gateway's assertion from the WebSocket upgrade.
 * Ordinary RPC calls can carry their own message headers, so those headers never supply this assertion.
 *
 * @category combinators
 */
export const serveMemberRequest = Effect.fnUntraced(function* <A, E, R>({
  model,
  fetch
}: {
  readonly model: HostedModel
  readonly fetch: Effect.Effect<A, E, R>
}): Effect.fn.Return<A, E, R | HttpServerRequest.HttpServerRequest> {
  return yield* serveMemberRequestAt({ path: HostedModel.memberPath(model), fetch })
})

/**
 * Run a member API request served at a fixed `path` (the access model's `/access/member`) with the model gateway's
 * assertion from the WebSocket upgrade, as `serveMemberRequest` does for a hosted model's member address. A refusal
 * of the asserted member is reported against `path`.
 *
 * @category combinators
 */
export const serveMemberRequestAt = Effect.fnUntraced(function* <A, E, R>({
  path,
  fetch
}: {
  readonly path: string
  readonly fetch: Effect.Effect<A, E, R>
}): Effect.fn.Return<A, E, R | HttpServerRequest.HttpServerRequest> {
  const request = yield* HttpServerRequest.HttpServerRequest
  const address =
    request.method === "GET" && O.exists(Headers.get(request.headers, "upgrade"), (value) => /^websocket$/i.test(value))
      ? Headers.get(request.headers, addressedMemberHeader)
      : O.none()
  return yield* fetch.pipe(
    Effect.provideService(
      AddressedMember,
      O.map(address, (id) => ({ id, reportingRequest: request.modify({ url: path }) }))
    ),
    Effect.provideService(ServedToMembers, true)
  )
})

/**
 * The verdict on a call's headers, its end set as the call's expiry: a pushed read is closed at `until` and judged
 * again, so a session that ends, or a member removed from the organization, is noticed within a minute. The
 * gateway's addressed member can only narrow the verdict, before a live read is authorized.
 *
 * @category programs
 */
export const verdictOn = Effect.fn("Usage.verdictOn")(function* (
  headers: Headers.Headers
): Effect.fn.Return<SessionVerdict, NotSignedIn | StorageUnavailable, SessionLookup> {
  const sessions = yield* SessionLookup
  const verdict = yield* sessions.verdictOf(headers)
  const addressed = yield* AddressedMember
  if (O.isSome(addressed) && !O.contains(MemberId.makeOption(addressed.value.id), verdict.member.id)) {
    const who = SessionVerdict.annotations(verdict)
    yield* Span.note(who)
    return yield* NotSignedIn.make({ detail: AccessReason.cases.AnotherMember.make({}), cause: "AnotherMember" }).pipe(
      Effect.withErrorReporting({}),
      Span.logAnnotations(who),
      // This canonical URL is scoped to reporting the refusal. The transport keeps the original request.
      Effect.provideService(HttpServerRequest.HttpServerRequest, addressed.value.reportingRequest)
    )
  }
  yield* Domain.setExpiry(verdict.until.pipe(DateTime.toEpochMillis))
  return verdict
}, Span.outcome())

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
   * import { SessionLookup, noOperator } from "@inventory/kernel/SessionLookup"
   * import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
   * import { asSessionMember } from "./Session.layer.ts"
   *
   * const refusal = NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
   * const lookup = SessionLookup.of({
   *   verdictOf: Effect.fn("SessionLookup.verdictOf")(() => Effect.fail(refusal)),
   *   memberNow: Effect.fn("SessionLookup.memberNow")(() => Effect.succeedNone),
   *   operatorOf: noOperator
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
   * import { SessionLookup, noOperator } from "@inventory/kernel/SessionLookup"
   * import { StorageUnavailable } from "@inventory/kernel/Storage"
   * import { asSessionMember } from "./Session.layer.ts"
   *
   * const refusal = StorageUnavailable.make({ during: "Read" })
   * const lookup = SessionLookup.of({
   *   verdictOf: Effect.fn("SessionLookup.verdictOf")(() => Effect.fail(refusal)),
   *   memberNow: Effect.fn("SessionLookup.memberNow")(() => Effect.succeedNone),
   *   operatorOf: noOperator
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

/** What a call run as a request's member gives: refused `NotSignedIn`, or a failed read of the session, before it runs. */
type CatalogCalled<A, E, R> = Effect.Effect<
  A,
  E | NotSignedIn | StorageUnavailable,
  Exclude<R, CatalogActor.CurrentActor> | SessionLookup
>

/**
 * `self` run as the member the session on `headers` acts as, for the catalog's model: the same verdict and expiry as
 * `asSessionMember`, the member's ids, name, and role as the catalog's `CurrentActor`, with no agent, since a call to the
 * model's Worker acts for the signed-in person. A call with no session, or from
 * a page opened for somebody else, is refused `NotSignedIn` with the lookup's sentence before `self` runs.
 *
 * @category combinators
 */
export const asCatalogMember: {
  /**
   * Data-last: the request headers first, for a pipe.
   *
   * **Example** (Refusing a signed-out catalog member call)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Headers from "effect/http/Headers"
   * import { SessionLookup, noOperator } from "@inventory/kernel/SessionLookup"
   * import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
   * import { asCatalogMember } from "./Session.layer.ts"
   *
   * const refusal = NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
   * const lookup = SessionLookup.of({
   *   verdictOf: Effect.fn("SessionLookup.verdictOf")(() => Effect.fail(refusal)),
   *   memberNow: Effect.fn("SessionLookup.memberNow")(() => Effect.succeedNone),
   *   operatorOf: noOperator
   * })
   * const operation = Effect.succeed("allowed").pipe(asCatalogMember(Headers.empty))
   * const failure = await Effect.runPromise(operation.pipe(Effect.provideService(SessionLookup, lookup), Effect.flip))
   * failure._tag // => "NotSignedIn"
   * ```
   */
  (headers: Headers.Headers): <A, E, R>(self: Effect.Effect<A, E, R>) => CatalogCalled<A, E, R>
  /**
   * Data-first: the operation, then the request headers.
   *
   * **Example** (Propagating a failed session read on a catalog member call)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Headers from "effect/http/Headers"
   * import { SessionLookup, noOperator } from "@inventory/kernel/SessionLookup"
   * import { StorageUnavailable } from "@inventory/kernel/Storage"
   * import { asCatalogMember } from "./Session.layer.ts"
   *
   * const refusal = StorageUnavailable.make({ during: "Read" })
   * const lookup = SessionLookup.of({
   *   verdictOf: Effect.fn("SessionLookup.verdictOf")(() => Effect.fail(refusal)),
   *   memberNow: Effect.fn("SessionLookup.memberNow")(() => Effect.succeedNone),
   *   operatorOf: noOperator
   * })
   * const operation = asCatalogMember(Effect.succeed("allowed"), Headers.empty)
   * const failure = await Effect.runPromise(operation.pipe(Effect.provideService(SessionLookup, lookup), Effect.flip))
   * failure._tag // => "StorageUnavailable"
   * ```
   */
  <A, E, R>(self: Effect.Effect<A, E, R>, headers: Headers.Headers): CatalogCalled<A, E, R>
} = dual(
  2,
  Effect.fn("Catalog.Session")(function* <A, E, R>(
    self: Effect.Effect<A, E, R>,
    headers: Headers.Headers
  ): Effect.fn.Return<A, E | NotSignedIn | StorageUnavailable, SessionLookup | Exclude<R, CatalogActor.CurrentActor>> {
    const verdict = yield* verdictOn(headers)
    const who = SessionVerdict.annotations(verdict)
    yield* Span.note(who)
    const baseActor = {
      organizationId: verdict.member.organizationId,
      memberId: verdict.member.id,
      name: verdict.member.name,
      role: verdict.member.role,
      agent: O.none()
    }
    const actor = O.match(verdict.impersonator, {
      onNone: () => CatalogActor.Actor.make(baseActor),
      onSome: (operator) => CatalogActor.Actor.make({ ...baseActor, operator })
    })
    const provided = self.pipe(
      Effect.provideService(CatalogActor.CurrentActor, actor),
      Span.under(who),
      Span.logAnnotations(who)
    )
    return yield* O.match(verdict.impersonator, {
      onNone: () => provided,
      onSome: (name) => provided.pipe(Effect.provideService(ActingOperator, { name }))
    })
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
 * The catalog's `session` with an agent acting for whoever it finds, allowed no more than the agent's `run` is.
 *
 * **When to use**
 *
 * Use it in place of the member's session where an agent's tools are served, so every command and read they send is
 * held to the run's `maxRole`.
 *
 * **Details**
 *
 * The member's own session runs first, with its expiry and its operator, and the actor it provides is then lowered by
 * the catalog's `throughAgent`.
 *
 * **Gotchas**
 *
 * The run is the host's to name: no header selects the agent or raises its role.
 *
 * @category constructors
 */
export const agentSession = ({
  session,
  run
}: {
  readonly session: CatalogSessionMiddleware.Session["Service"]
  readonly run: AgentRun
}): CatalogSessionMiddleware.Session["Service"] =>
  CatalogSessionMiddleware.Session.of((effect, call) =>
    session(Effect.updateService(effect, CatalogActor.CurrentActor, CatalogActor.throughAgent(run)), call)
  )

/** What a call run as a request's member gives the access model: refused `NotSignedIn`, or a failed session read. */
type AccessCalled<A, E, R> = Effect.Effect<
  A,
  E | NotSignedIn | StorageUnavailable,
  Exclude<R, AccessActor.CurrentActor> | SessionLookup
>

/**
 * Whether an operator is at the keyboard, as the session says: impersonating the member when the session names one,
 * a named operator signed in under their own membership when the account is on the operator list, else none.
 */
const operatorIn = (verdict: SessionVerdict): AccessActor.OperatorPresence =>
  O.isSome(verdict.impersonator)
    ? AccessActor.OperatorPresence.Enum.Impersonating
    : verdict.operator
      ? AccessActor.OperatorPresence.Enum.Named
      : AccessActor.OperatorPresence.Enum.None

/**
 * `self` run as the member the session on `headers` acts as, for the access model: the same verdict and expiry as
 * `asSessionMember`, the member's ids and role as the access model's `CurrentActor`, with no agent, since a call to the
 * model's Worker acts for the signed-in person, and whether an operator is at the keyboard. A call with no session, or
 * from a page opened for somebody else, is refused `NotSignedIn` with the lookup's sentence before `self` runs.
 *
 * **Gotchas**
 *
 * The model's Worker reads the operator list (`AUTH_OPERATOR_EMAILS`) as the site does, so a named operator acting
 * under their own membership reads here as `Named`, and the access model refuses them a membership change itself.
 *
 * @category combinators
 */
export const asAccessMember: {
  /**
   * Data-last: the request headers first, for a pipe.
   *
   * **Example** (Refusing a signed-out access member call)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Headers from "effect/http/Headers"
   * import { SessionLookup, noOperator } from "@inventory/kernel/SessionLookup"
   * import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
   * import { asAccessMember } from "./Session.layer.ts"
   *
   * const refusal = NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
   * const lookup = SessionLookup.of({
   *   verdictOf: Effect.fn("SessionLookup.verdictOf")(() => Effect.fail(refusal)),
   *   memberNow: Effect.fn("SessionLookup.memberNow")(() => Effect.succeedNone),
   *   operatorOf: noOperator
   * })
   * const operation = Effect.succeed("allowed").pipe(asAccessMember(Headers.empty))
   * const failure = await Effect.runPromise(operation.pipe(Effect.provideService(SessionLookup, lookup), Effect.flip))
   * failure._tag // => "NotSignedIn"
   * ```
   */
  (headers: Headers.Headers): <A, E, R>(self: Effect.Effect<A, E, R>) => AccessCalled<A, E, R>
  /**
   * Data-first: the operation, then the request headers.
   *
   * **Example** (Propagating a failed session read on an access member call)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as Headers from "effect/http/Headers"
   * import { SessionLookup, noOperator } from "@inventory/kernel/SessionLookup"
   * import { StorageUnavailable } from "@inventory/kernel/Storage"
   * import { asAccessMember } from "./Session.layer.ts"
   *
   * const refusal = StorageUnavailable.make({ during: "Read" })
   * const lookup = SessionLookup.of({
   *   verdictOf: Effect.fn("SessionLookup.verdictOf")(() => Effect.fail(refusal)),
   *   memberNow: Effect.fn("SessionLookup.memberNow")(() => Effect.succeedNone),
   *   operatorOf: noOperator
   * })
   * const operation = asAccessMember(Effect.succeed("allowed"), Headers.empty)
   * const failure = await Effect.runPromise(operation.pipe(Effect.provideService(SessionLookup, lookup), Effect.flip))
   * failure._tag // => "StorageUnavailable"
   * ```
   */
  <A, E, R>(self: Effect.Effect<A, E, R>, headers: Headers.Headers): AccessCalled<A, E, R>
} = dual(
  2,
  Effect.fn("Access.Session")(function* <A, E, R>(
    self: Effect.Effect<A, E, R>,
    headers: Headers.Headers
  ): Effect.fn.Return<A, E | NotSignedIn | StorageUnavailable, SessionLookup | Exclude<R, AccessActor.CurrentActor>> {
    const verdict = yield* verdictOn(headers)
    const who = SessionVerdict.annotations(verdict)
    yield* Span.note(who)
    const actor = AccessActor.Actor.make({
      organizationId: verdict.member.organizationId,
      memberId: verdict.member.id,
      role: verdict.member.role,
      agent: O.none(),
      operator: operatorIn(verdict)
    })
    return yield* self.pipe(
      Effect.provideService(AccessActor.CurrentActor, actor),
      Span.under(who),
      Span.logAnnotations(who)
    )
  })
)

/**
 * The access model's `Session` over `SessionLookup`: each call run `asAccessMember` of its own headers, judged as a
 * usage or a catalog call is, by the one lookup.
 *
 * @category layers
 */
export const AccessSession = Layer.effect(
  AccessSessionMiddleware.Session,
  Effect.gen(function* () {
    const sessions = yield* SessionLookup
    return AccessSessionMiddleware.Session.of((effect, { headers }) =>
      asAccessMember(effect, headers).pipe(Effect.provideService(SessionLookup, sessions))
    )
  })
)

/**
 * The agent the site's Worker stated on a call to the knowledge model's server Api, or none: a member Api's call is
 * never read for one, and a header the model cannot read is a defect of the site, not a caller.
 */
const statedAgent = Effect.fn("Knowledge.statedAgent")(function* (
  headers: Headers.Headers
): Effect.fn.Return<O.Option<KnowledgeCaller.Agent>> {
  const toMembers = yield* ServedToMembers
  const stated = toMembers ? O.none() : Headers.get(headers, statedCallerHeader)
  if (O.isNone(stated)) return O.none()
  const agent = S.decodeOption(StatedCaller)(stated.value)
  if (O.isNone(agent))
    return yield* Effect.die(Invariant.make({ message: "The site stated a knowledge caller the model cannot read" }))
  return agent
})

/** The knowledge actor the session on a call's headers signs in: a person, with no agent run. */
const sessionActor = Effect.fn("Knowledge.sessionActor")(function* (
  headers: Headers.Headers
): Effect.fn.Return<KnowledgeActor.Actor, NotSignedIn | StorageUnavailable, SessionLookup> {
  const verdict = yield* verdictOn(headers)
  return KnowledgeActor.Actor.make({
    organizationId: verdict.member.organizationId,
    memberId: verdict.member.id,
    role: verdict.member.role,
    agent: O.none()
  })
})

/**
 * The knowledge model's `Session` over `SessionLookup`: each call runs as the agent the site's Worker stated on the
 * server Api, or else as the member its own headers sign in, judged by the one lookup as a usage, catalog or access
 * call is, and refused `NotSignedIn` before it runs when no member does.
 *
 * **Details**
 *
 * The site checks an agent's token and its scopes itself, then states the agent in `statedCallerHeader` on its own
 * call over the binding, and removes that header from every request it forwards. The model reads it only on a call
 * that did not come through a member Api's address.
 *
 * decision: 2026-12-17-the-site-states-an-agent-caller-to-the-model-worker
 *
 * **Gotchas**
 *
 * A person's actor carries no agent run: a session is a person's. A stated agent's actor carries the run its token's
 * scope caps, so the model judges both the member's role and the cap.
 *
 * @category layers
 */
export const KnowledgeSession = Layer.effect(
  KnowledgeSessionMiddleware.Session,
  Effect.gen(function* () {
    const sessions = yield* SessionLookup
    const asCaller = Effect.fn("Knowledge.Session")(function* <A, E, R>(call: {
      readonly self: Effect.Effect<A, E, R>
      readonly headers: Headers.Headers
    }): Effect.fn.Return<
      A,
      E | NotSignedIn | StorageUnavailable,
      SessionLookup | Exclude<R, KnowledgeActor.CurrentActor>
    > {
      const stated = yield* statedAgent(call.headers)
      const actor = yield* O.match(stated, {
        onNone: () => sessionActor(call.headers),
        onSome: (agent) => Effect.succeed(actorOfCaller(agent))
      })
      const who = {
        "actor.id": actor.memberId,
        "actor.role": actor.role,
        "organization.id": actor.organizationId
      }
      yield* Span.note(who)
      return yield* call.self.pipe(
        Effect.provideService(KnowledgeActor.CurrentActor, actor),
        Span.under(who),
        Span.logAnnotations(who)
      )
    })
    return KnowledgeSessionMiddleware.Session.of((self, { headers }) =>
      asCaller({ self, headers }).pipe(Effect.provideService(SessionLookup, sessions))
    )
  })
)

/**
 * The access model's `AdminSession` over `SessionLookup`: a call with a named operator's own session or MCP bearer, runs as that operator (`CurrentOperator`); any other session is refused `NotAnOperator`, and no
 * session at all `NotSignedIn`, before a command is decided.
 *
 * **Gotchas**
 *
 * The model checks the credential itself. The site never states an operator id. An operator signed in as somebody
 * else is that person here, so is refused.
 *
 * @category layers
 */
export const AccessAdminSession = Layer.effect(
  AdminSessionMiddleware.AdminSession,
  Effect.gen(function* () {
    const sessions = yield* SessionLookup
    return AdminSessionMiddleware.AdminSession.of((effect, { headers, rpc }) =>
      // Departure needs the private coordinator's exact slug check and exclusive ticket.
      rpc.key === RemoveOrganization.Command.rpc.key
        ? Effect.fail(NotAnOperator.make({}))
        : sessions.operatorOf(headers).pipe(
            Effect.flatMap(
              O.match({
                onNone: () => Effect.fail(NotAnOperator.make({})),
                onSome: (userId) => effect.pipe(Effect.provideService(CurrentOperator, Operator.make({ userId })))
              })
            )
          )
    )
  })
)
