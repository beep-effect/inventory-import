/**
 * THE ONE SESSION LOOKUP. The kernel's `SessionLookup` on Better Auth and the member directory: the session cookie
 * names a user and their active organization, their membership there is the member, and the header a page names its
 * member in (`pageMemberHeader`) can only refuse, when the session's member is somebody else by then. The `/api/v1`
 * `Identity` middleware (`SessionIdentityLive`) rests on it, and so does every model's `Session` middleware (the usage
 * model's on the model's Worker first, `apps/model/src/Session.layer.ts`), so who acts is decided by one rule (Benjamin,
 * 2026-11-26, "A port in the kernel").
 * The one thing not to break: nothing in a header or a payload names who acts.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Headers from "effect/http/Headers"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import * as Span from "@beep/observability/Span"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import { accessHandlers } from "@inventory/access-domain/Access.handlers"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import { Member, MemberKey } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, SessionVerdict } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { requestSession, signedIn, webHeadersOf } from "./internal/signedIn.ts"
import { sessionRefused } from "./internal/storage.ts"

/**
 * `SessionLookup` over Better Auth's session and the member directory. A verdict is trusted for a minute at most,
 * and never past the session's own end (`expiresAt`, as Better Auth's stored row says when it is read).
 *
 * @category layers
 */
export const SessionLookupLive: Layer.Layer<SessionLookup, never, BetterAuth | MemberDirectory> = Layer.effect(
  SessionLookup,
  Effect.gen(function* () {
    const auth = yield* BetterAuth
    const directory = yield* MemberDirectory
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
        const page = yield* Effect.option(S.decodeEffect(MemberKey)(named.value))
        if (!O.contains(page, Member.key(member))) {
          return yield* NotSignedIn.make({
            reason: "This page was opened for somebody else than is signed in now. Load the page again.",
            cause: "another member"
          })
        }
      }
      const now = yield* DateTime.now
      // The session's own end, as its stored row says now: a verdict is never trusted past it.
      const verdict = SessionVerdict.judged({
        member,
        at: now,
        sessionEnds: O.map(session, (signedInAs) => signedInAs.expiresAt)
      })
      yield* Span.note(SessionVerdict.annotations(verdict))
      return verdict
      // A request that is not signed in reads `refused` with `error.type` NotSignedIn; its reason stays off the span.
    }, Span.outcome())
    const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(function* (
      member: Pick<Member, "id" | "organizationId">
    ): Effect.fn.Return<O.Option<Member>, StorageUnavailable> {
      return yield* directory.stillIn(member)
    })
    return SessionLookup.of({ verdictOf, memberNow })
  })
)
