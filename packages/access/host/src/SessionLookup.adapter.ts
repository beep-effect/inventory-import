/**
 * THE ONE SESSION LOOKUP. The kernel's {@link SessionLookup} on Better Auth and the member directory: the
 * session cookie names a user and their active organization, their membership there is the member, and the
 * header a page names its member in ({@link pageMemberHeader}) can only refuse, when the session's member is
 * somebody else by then. The `/api/v1` `Identity` middleware and each model's `Session` middleware use this
 * lookup to resolve the actor consistently. The one thing not to break: nothing in a header or a payload names
 * who acts.
 *
 * **Details**
 *
 * decision: 2026-12-16-the-models-worker-reads-the-operator-list-itself
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Headers from "effect/http/Headers"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import * as Span from "@beep/observability/Span"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import { accessHandlers } from "@inventory/access-domain/Access.handlers"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import type { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import type { UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member, MemberKey } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, SessionVerdict } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import { namedOperators } from "./AccountRecovery.config.ts"
import { AuthModels, findAuthRow } from "./internal/authRead.ts"
import { namesOperator } from "./internal/operatorEmail.ts"
import { memberNowOf } from "./internal/sessionLookup.ts"
import { requestSession, signedIn, webHeadersOf } from "./internal/signedIn.ts"
import { readRefused, sessionRefused } from "./internal/storage.ts"

/**
 * Implements {@link SessionLookup} using the {@link BetterAuth} session and {@link MemberDirectory}. A
 * {@link SessionVerdict} is trusted for at most a minute and never past the stored session's `expiresAt`.
 *
 * @category layers
 */
export const SessionLookupLive: Layer.Layer<SessionLookup, never, BetterAuth | MemberDirectory> = Layer.effect(
  SessionLookup,
  Effect.gen(function* () {
    const auth = yield* BetterAuth
    const directory = yield* MemberDirectory
    const operators = yield* namedOperators.pipe(
      Effect.catchTag("ConfigError", () =>
        Effect.die(Invariant.make({ message: "AUTH_OPERATOR_EMAILS is not a comma-separated list of emails" }))
      )
    )
    const verifiedOperator = Effect.fnUntraced(function* (
      user: SignedInUser
    ): Effect.fn.Return<boolean, StorageUnavailable> {
      if (!namesOperator(operators, Redacted.value(user.email))) return false
      const account = yield* findAuthRow({
        adapter: auth.adapter,
        spec: AuthModels.verification,
        where: [{ field: "id", value: user.userId }]
      }).pipe(readRefused("SessionLookup.verifiedOperator"))
      return O.exists(account, (row) => row.emailVerified)
    })
    const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")(function* (
      headers: Headers.Headers
    ): Effect.fn.Return<SessionVerdict, NotSignedIn | StorageUnavailable> {
      // Better Auth reads the session's row: its failing is the records not reached, as the member directory's is.
      const session = yield* requestSession({ auth, headers: webHeadersOf(headers) }).pipe(sessionRefused)
      const user = yield* signedIn(session)
      const member = yield* accessHandlers.actorOf(user).pipe(Effect.provideService(MemberDirectory, directory))
      // The page that sent it is another member's (somebody signed in, out or switched in another tab of the same
      // browser): refused before anything runs, so nothing is done as, or read for, whoever the cookie is now. The
      // header is read as a member's key (`MemberKey`, the page's `Member.key`); a text that is not one names no
      // member's page and is refused the same way.
      const named = Headers.get(headers, pageMemberHeader)
      if (O.isSome(named)) {
        const page = yield* Effect.option(MemberKey.decodeEffect(named.value))
        if (!O.contains(page, Member.key(member))) {
          return yield* NotSignedIn.make({
            detail: AccessReason.cases.AnotherMember.make({}),
            cause: "AnotherMember"
          })
        }
      }
      const now = yield* DateTime.now
      const asSomebodyElse = O.exists(session, (signedInAs) => O.isSome(signedInAs.impersonatorName))
      const operator = O.isSome(user) && !asSomebodyElse ? yield* verifiedOperator(user.value) : false
      // The session's own end, as its stored row says now: a verdict is never trusted past it.
      const verdict = SessionVerdict.judged({
        member,
        at: now,
        sessionEnds: O.map(session, (signedInAs) => signedInAs.expiresAt),
        operator,
        impersonator: O.flatMap(session, (signedInAs) =>
          O.flatMap(signedInAs.impersonatorName, (name) => DisplayName.decodeOption(name))
        )
      })
      yield* Span.note(SessionVerdict.annotations(verdict))
      return verdict
      // A request that is not signed in reads `refused` with `error.type` NotSignedIn; its reason stays off the span.
    }, Span.outcome())
    const memberNow: SessionLookupShape["memberNow"] = memberNowOf(directory)
    // The operator list is read here as on a verdict, without asking for a membership: the operator who founds an
    // organization may belong to none. An operator signed in as somebody else acts as that person, never as the
    // operator. A listed email nobody has verified names no operator: its account's row is read for the flag, as
    // impersonation's own check reads it.
    const operatorOf: SessionLookupShape["operatorOf"] = Effect.fn("SessionLookup.operatorOf")(function* (
      headers: Headers.Headers
    ): Effect.fn.Return<O.Option<UserId>, NotSignedIn | StorageUnavailable> {
      const session = yield* requestSession({ auth, headers: webHeadersOf(headers) }).pipe(sessionRefused)
      const user = yield* signedIn(session)
      if (O.isNone(user)) {
        return yield* NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
      }
      const asSomebodyElse = O.exists(session, (signedInAs) => O.isSome(signedInAs.impersonatorName))
      if (asSomebodyElse) return O.none()
      const named = yield* verifiedOperator(user.value)
      return named ? O.some(user.value.userId) : O.none()
    }, Span.outcome())
    return SessionLookup.of({ verdictOf, memberNow, operatorOf })
  })
)
