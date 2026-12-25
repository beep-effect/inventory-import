/**
 * TEST IDENTITY. There are no credentials: the `x-acting-as` header ({@link actingAsHeader}) names a member, and
 * a request without it acts as `defaultMemberId`. Handler and database tests use {@link HeaderIdentity} to run
 * as a fixed actor. The Worker does not: it is given `SessionIdentityLive` (SessionIdentity.adapter.ts), which
 * reads the session cookie; the app's build checks this layer is not in the Worker bundle (its `build identity`
 * command), and its Auth.slow.test.ts checks the header changes nothing there.
 *
 * **Details**
 *
 * `requireRole` (@inventory/kernel/Actor) is shared by both: role checks run on the server whichever identity is in place.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Types from "effect/Types"
import type * as Headers from "effect/http/Headers"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import type * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { BetterAuthOptions } from "better-auth"
import { testUtils } from "better-auth/plugins"

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"
import * as Span from "@beep/observability/Span"
import { withStatics } from "@beep/schema/SchemaUtils"

import { actingAsHeader } from "@inventory/access-contract/Access.contract"
import { AccessMemoryRef } from "@inventory/access-domain/AccessState.memory"
import { AuditTrailStore } from "@inventory/access-domain/Activity/AuditTrailStore.port"
import { GroupStore } from "@inventory/access-domain/People/GroupStore.port"
import { PeopleStore } from "@inventory/access-domain/People/PeopleStore.port"
import type { MemberDirectoryShape } from "@inventory/access-domain/Session/MemberDirectory.port"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import type { Activity } from "@inventory/kernel/Activity"
import { CurrentActor } from "@inventory/kernel/Actor"
import { Identity } from "@inventory/kernel/Identity"
import { MemberId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, SessionVerdict, noOperator } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { MemberDirectoryD1 } from "./MemberDirectory.adapter.ts"
import { ActingHeaders } from "./internal/actingHeaders.ts"
import { $I } from "./internal/identity.ts"
import { memberNowOf } from "./internal/sessionLookup.ts"

const ActingHeader = S.OptionFromUndefinedOr(MemberId).pipe(
  $I.annotate("ActingHeader", { description: "A supplied test member ID, or None when the header is omitted" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema)
  }))
)
const defaultMemberId = MemberId.make("mem_dana")

const memberForHeader = Effect.fnUntraced(function* ({
  directory,
  header
}: {
  readonly directory: MemberDirectoryShape
  readonly header: string | undefined
}): Effect.fn.Return<Member, NotSignedIn | StorageUnavailable> {
  // The header's value is not echoed: what a request sent is not repeated to the screen or the log.
  const refused = () => NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
  const id = yield* ActingHeader.decodeEffect(header).pipe(Effect.mapError(refused))
  const member = yield* O.match(id, { onNone: () => directory.byId(defaultMemberId), onSome: directory.byId })
  return yield* Effect.fromOption(member, refused)
})

/**
 * The test implementation of the {@link Identity} middleware: resolves the member named by the
 * {@link actingAsHeader} header. Marked pure, so a production bundle, which never provides it, leaves it out.
 * Every span and log line inside the request carries the actor's and organization's ids (never a name), as with
 * the session identity.
 *
 * @category layers
 */
export const HeaderIdentity = /* @__PURE__ */ Layer.effect(
  Identity,
  /* @__PURE__ */ Effect.gen(function* () {
    const directory = yield* MemberDirectory
    return Identity.of(
      Effect.fn("Identity.provide")(function* (httpEffect): Effect.fn.Return<
        HttpServerResponse.HttpServerResponse,
        NotSignedIn | StorageUnavailable | Types.unhandled,
        HttpServerRequest.HttpServerRequest
      > {
        const request = yield* HttpServerRequest.HttpServerRequest
        const member = yield* memberForHeader({ directory, header: request.headers[actingAsHeader] })
        const who = Member.annotations(member)
        yield* Span.note(who)
        // Reported here, inside who acted, so a refusal's line or a defect's names them; the HTTP layer's own report
        // of the same failure, outside, finds it written and writes nothing.
        return yield* httpEffect.pipe(
          Effect.withErrorReporting,
          Effect.provideService(CurrentActor, member),
          Span.under(who),
          Span.logAnnotations(who)
        )
      })
    )
  })
)

/**
 * The test implementation of the kernel's {@link SessionLookup}, the counterpart of {@link HeaderIdentity} for
 * what reads a session itself (the usage model the site's Worker runs in memory, the forwarding route's check of
 * a live read's address): the member named by {@link actingAsHeader}, or `defaultMemberId` without it, as
 * {@link MemberDirectory} gives them, trusted for a minute. Marked pure, so a production bundle, which never provides
 * it, leaves it out. The Worker is given `SessionLookupLive`.
 *
 * @category layers
 */
export const HeaderSessions = /* @__PURE__ */ Layer.effect(
  SessionLookup,
  /* @__PURE__ */ Effect.gen(function* () {
    const directory = yield* MemberDirectory
    const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")(function* (
      headers: Headers.Headers
    ): Effect.fn.Return<SessionVerdict, NotSignedIn | StorageUnavailable> {
      const member = yield* memberForHeader({ directory, header: headers[actingAsHeader] })
      const at = yield* DateTime.now
      return SessionVerdict.judged({ member, at, sessionEnds: O.none(), operator: false, impersonator: O.none() })
    })
    const memberNow: SessionLookupShape["memberNow"] = memberNowOf(directory)
    const operatorOf: SessionLookupShape["operatorOf"] = noOperator
    return SessionLookup.of({ verdictOf, memberNow, operatorOf })
  })
)

/**
 * The access ports in memory, over one {@link AccessMemoryRef}, for a fast test that acts as one member whatever the
 * {@link actingAsHeader} header says: {@link MemberDirectory} resolves every request to `member`, and the audit trail starts with `lines`.
 *
 * @category layers
 */
export const actingAs = (options: { readonly member: Member; readonly lines: ReadonlyArray<Activity> }) =>
  Layer.effect(
    MemberDirectory,
    Effect.gen(function* () {
      const memory = yield* MemberDirectory
      // The twin's own members, but the two that find who a request acts as.
      const organizationsOf: MemberDirectoryShape["organizationsOf"] = memory.organizationsOf
      const inOrganization: MemberDirectoryShape["inOrganization"] = memory.inOrganization
      const testAccounts: MemberDirectoryShape["testAccounts"] = memory.testAccounts
      const stillIn: MemberDirectoryShape["stillIn"] = memory.stillIn
      const byId: MemberDirectoryShape["byId"] = Effect.fn("Members.findById")(function* (): Effect.fn.Return<
        O.Option<Member>
      > {
        return yield* Effect.succeedSome(options.member)
      })
      const actorFor: MemberDirectoryShape["actorFor"] = Effect.fn("Members.findByUser")(function* (): Effect.fn.Return<
        O.Option<Member>
      > {
        return yield* Effect.succeedSome(options.member)
      })
      return MemberDirectory.of({ actorFor, organizationsOf, inOrganization, testAccounts, byId, stillIn })
    })
  ).pipe(
    Layer.provideMerge(
      Layer.mergeAll(MemberDirectory.memory, PeopleStore.memory, GroupStore.memory, AuditTrailStore.memory).pipe(
        Layer.provide(
          AccessMemoryRef.seeded({
            memberships: [{ member: options.member, link: { state: "Unlinked" }, joinedAt: O.none() }],
            lines: options.lines
          })
        )
      )
    )
  )

/**
 * The D1 directory ({@link MemberDirectoryD1}) where the lookup by {@link HeaderIdentity} answers for whoever
 * `current` names, so one database can be used by several people in one test.
 *
 * @category layers
 */
export const directoryFollowing = (current: () => MemberId) =>
  Layer.effect(
    MemberDirectory,
    Effect.gen(function* () {
      const real = yield* MemberDirectory
      // The D1 directory's own members, but the one the header identity looks up.
      const actorFor: MemberDirectoryShape["actorFor"] = real.actorFor
      const organizationsOf: MemberDirectoryShape["organizationsOf"] = real.organizationsOf
      const inOrganization: MemberDirectoryShape["inOrganization"] = real.inOrganization
      const testAccounts: MemberDirectoryShape["testAccounts"] = real.testAccounts
      const stillIn: MemberDirectoryShape["stillIn"] = real.stillIn
      const byId: MemberDirectoryShape["byId"] = Effect.fn("Members.findById")(function* (): Effect.fn.Return<
        O.Option<Member>,
        StorageUnavailable
      > {
        return yield* real.byId(current())
      })
      return MemberDirectory.of({ actorFor, organizationsOf, inOrganization, testAccounts, byId, stillIn })
    })
  ).pipe(Layer.provide(MemberDirectoryD1))

/**
 * The {@link BetterAuth} it is given, whose stored rows are read one at a time by `findOne`, for a test of a reader
 * over the adapter. The session and everything else stay as given.
 *
 * @category layers
 */
export const authRowsBy = (
  findOne: BetterAuthShape["adapter"]["findOne"]
): Layer.Layer<BetterAuth, never, BetterAuth> =>
  Layer.effect(
    BetterAuth,
    Effect.gen(function* () {
      const given = yield* BetterAuth
      const handle: BetterAuthShape["handle"] = given.handle
      const endpoint: BetterAuthShape["endpoint"] = given.endpoint
      const session: BetterAuthShape["session"] = given.session
      const api: BetterAuthShape["api"] = given.api
      const adapter: BetterAuthShape["adapter"] = { ...given.adapter, findOne }
      const publicOrigin: BetterAuthShape["publicOrigin"] = given.publicOrigin
      return BetterAuth.of({ handle, endpoint, session, api, adapter, publicOrigin })
    })
  )

/**
 * Better Auth's configuration `rules` with its Test Utils plugin added, for a test's own construction of Better Auth
 * only: `(await auth.$context).test` then makes and saves users, organizations and members, and opens a session for a
 * user with no password (`login`, `getAuthHeaders`), as the plugin documents. Never in the Worker: the app's build
 * refuses a bundle that carries it (`markersIn`).
 *
 * **Example** (Open a session without signing in)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { withTestUtils } from "./AccessTest.test-layer.ts"
 *
 * const configured = withTestUtils({ plugins: [] })
 * A.map(configured.plugins, (plugin) => plugin.id)
 * // => ["test-utils"]
 * ```
 *
 * @category constructors
 */
export const withTestUtils = <Rules extends { readonly plugins: NonNullable<BetterAuthOptions["plugins"]> }>(
  rules: Rules
) => ({ ...rules, plugins: [...rules.plugins, testUtils()] as const })

/**
 * Provides the acting person's HTTP headers as {@link ActingHeaders} for an Effect under test so session-scoped
 * Better Auth calls run with the caller's signed-in session.
 *
 * @category combinators
 */
export const withActingHeaders =
  (headers: Headers) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, Exclude<R, ActingHeaders>> =>
    Effect.provideService(effect, ActingHeaders, { headers })
