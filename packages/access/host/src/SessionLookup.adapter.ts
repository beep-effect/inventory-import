/**
 * The API and model middleware use {@link SessionLookup} to resolve the acting member from the session
 * cookie and {@link MemberDirectory}. A mismatch with {@link pageMemberHeader} can only reject the request.
 * For admin calls, a verified MCP bearer can prove operator identity. Callers cannot supply an operator ID.
 *
 * **Details**
 *
 * When an authorization header is present, the lookup rejects mixed credentials and never falls back to a
 * session. {@link memberOfGrant} checks consent and membership before the operator account is verified.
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

import type { BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth, McpBearerVerdict } from "@beep/better-auth/BetterAuth"
import type { AuthSession } from "@beep/better-auth/BetterAuthSession"
import * as Span from "@beep/observability/Span"

import { pageMemberHeader } from "@inventory/access-contract/Access.contract"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import * as SessionHandlers from "@inventory/access-domain/Session/Session.handler"
import type { SignedInUser } from "@inventory/access-domain/Session/values/SignedInUser.value"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { UserId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"
import { Member, MemberKey } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, SessionVerdict } from "@inventory/kernel/SessionLookup"
import type { StorageUnavailable } from "@inventory/kernel/Storage"
import { DisplayName } from "@inventory/kernel/Text"

import { namedOperators } from "./AccountRecovery.config.ts"
import { itemsReadScope, mcpResourceOf } from "./McpIssuer.config.ts"
import { GrantClaims, memberOfGrant } from "./McpItems.http.ts"
import { AuthModels, findAuthRow } from "./internal/authRead.ts"
import { namesOperator } from "./internal/operatorEmail.ts"
import { memberNowOf } from "./internal/sessionLookup.ts"
import { requestSession, signedIn, webHeadersOf } from "./internal/signedIn.ts"
import { readRefused, sessionRefused } from "./internal/storage.ts"

/**
 * The site writes this header only on the private admin RPC. {@link SessionLookupOnBinding} reads it
 * as the expected issuer of the MCP bearer token.
 *
 * @category constants
 */
export const foundingIssuerHeader = "x-inventory-founding-issuer"

const lookup = (onBinding: boolean): Layer.Layer<SessionLookup, never, BetterAuth | MemberDirectory> =>
  Layer.effect(
    SessionLookup,
    Effect.gen(function* () {
      const auth = yield* BetterAuth
      const directory = yield* MemberDirectory
      const operators = yield* namedOperators.pipe(
        Effect.catchTag("ConfigError", () =>
          Effect.die(Invariant.make({ message: "AUTH_OPERATOR_EMAILS is not a comma-separated list of emails" }))
        )
      )
      const verifiedOperator = Effect.fnUntraced(function* (user: {
        readonly userId: UserId
        readonly email: Redacted.Redacted<string>
      }): Effect.fn.Return<O.Option<UserId>, StorageUnavailable> {
        if (!namesOperator(operators, Redacted.value(user.email))) return O.none()
        const account = yield* findAuthRow({
          adapter: auth.adapter,
          spec: AuthModels.verification,
          where: [
            { field: "id", value: user.userId },
            { field: "email", value: Redacted.value(user.email) }
          ]
        }).pipe(readRefused("SessionLookup.verifiedOperator"))
        return O.exists(account, (row) => row.emailVerified) ? O.some(user.userId) : O.none()
      })
      // Keep verification lazy so a refused page never needs an operator account read.
      const sessionIdentity = Effect.fnUntraced(function* (headers: Headers.Headers): Effect.fn.Return<
        {
          readonly session: O.Option<AuthSession>
          readonly user: O.Option<SignedInUser>
          readonly operatorId: Effect.Effect<O.Option<UserId>, StorageUnavailable>
        },
        StorageUnavailable
      > {
        const session = yield* requestSession({ auth, headers: webHeadersOf(headers) }).pipe(sessionRefused)
        const user = yield* signedIn(session)
        const impersonating = O.exists(session, (current) => O.isSome(current.impersonatorName))
        const operatorId = O.isSome(user) && !impersonating ? verifiedOperator(user.value) : Effect.succeedNone
        return { session, user, operatorId }
      })
      const verdictOf: SessionLookupShape["verdictOf"] = Effect.fn("SessionLookup.verdictOf")(function* (
        headers: Headers.Headers
      ): Effect.fn.Return<SessionVerdict, NotSignedIn | StorageUnavailable> {
        const { session, user, operatorId } = yield* sessionIdentity(headers)
        const member = yield* SessionHandlers.actorOf(user).pipe(Effect.provideService(MemberDirectory, directory))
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
        const operatorFound = yield* operatorId
        const operator = O.isSome(operatorFound)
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
      type Bearer = NonNullable<BetterAuthShape["mcpBearer"]>
      const verifiedGrant = Effect.fnUntraced(function* ({
        bearer,
        headers
      }: {
        readonly bearer: Bearer
        readonly headers: Headers.Headers
      }): Effect.fn.Return<O.Option<GrantClaims>, StorageUnavailable> {
        const origin = onBinding ? Headers.get(headers, foundingIssuerHeader) : O.some(bearer.issuer)
        if (O.isNone(origin)) return O.none()
        const issuer = origin.value
        const web = new Request(bearer.issuer, { headers: webHeadersOf(headers) })
        const verified = yield* bearer
          .verify(web, { issuer, audience: mcpResourceOf(issuer), scope: itemsReadScope })
          .pipe(sessionRefused)
        if (McpBearerVerdict.$is("Rejected")(verified)) return O.none()
        return yield* GrantClaims.decodeUnknownEffect(verified.claims).pipe(Effect.option)
      })
      const grantOperator = Effect.fnUntraced(function* ({
        bearer,
        grant
      }: {
        readonly bearer: Bearer
        readonly grant: GrantClaims
      }): Effect.fn.Return<O.Option<UserId>, StorageUnavailable> {
        const member = yield* memberOfGrant({ bearer, grant }).pipe(
          Effect.provideService(MemberDirectory, directory),
          Effect.asSome,
          Effect.catchTag("McpRefused", () => Effect.succeedNone)
        )
        if (O.isNone(member)) return O.none()
        return yield* verifiedOperator({ userId: UserId.make(grant.sub), email: grant.email })
      })
      const bearerOperator = Effect.fnUntraced(function* (
        headers: Headers.Headers
      ): Effect.fn.Return<O.Option<UserId>, StorageUnavailable> {
        const served = O.fromUndefinedOr(auth.mcpBearer)
        if (O.isNone(served) || Headers.has(headers, "cookie")) return O.none()
        const bearer = served.value
        const claims = yield* verifiedGrant({ bearer, headers })
        if (O.isNone(claims)) return O.none()
        return yield* grantOperator({ bearer, grant: claims.value })
      })
      // A session needs no membership. The operator who founds an
      // organization may belong to none. An operator signed in as somebody else acts as that person, never as the
      // operator. A listed email nobody has verified names no operator: its account's row is read for the flag, as
      // impersonation's own check reads it.
      const operatorOf: SessionLookupShape["operatorOf"] = Effect.fn("SessionLookup.operatorOf")(function* (
        headers: Headers.Headers
      ): Effect.fn.Return<O.Option<UserId>, NotSignedIn | StorageUnavailable> {
        // Never fall back to a session when a bearer fails or the credentials are mixed.
        if (Headers.has(headers, "authorization")) return yield* bearerOperator(headers)
        const { user, operatorId } = yield* sessionIdentity(headers)
        if (O.isNone(user)) {
          return yield* NotSignedIn.make({ detail: AccessReason.cases.SignIn.make({}) })
        }
        return yield* operatorId
      }, Span.outcome())
      return SessionLookup.of({ verdictOf, memberNow, operatorOf })
    })
  )

/**
 * Implements {@link SessionLookup} using the {@link BetterAuth} session and {@link MemberDirectory}. A
 * {@link SessionVerdict} is trusted for at most a minute and never past the stored session's `expiresAt`.
 * This layer checks MCP bearer tokens against the configured issuer. On the private binding,
 * {@link SessionLookupOnBinding} instead reads the expected issuer from the site's admin request.
 *
 * @category layers
 */
export const SessionLookupLive = lookup(false)

/**
 * Implements {@link SessionLookup} on the private binding. The site's admin client supplies the expected
 * bearer issuer through {@link foundingIssuerHeader}. {@link SessionLookupLive} uses the configured issuer.
 *
 * @category layers
 */
export const SessionLookupOnBinding = lookup(true)
