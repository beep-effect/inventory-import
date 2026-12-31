/**
 * SIGNED-IN IDENTITY. The Worker's {@link Identity} middleware for what stays on `/api/v1`: the one session lookup
 * ({@link SessionLookupLive}, the kernel's {@link SessionLookup}) names the member, and this provides them as the kernel's
 * {@link CurrentActor}. Nothing in a request header or payload can choose who the actor is; the header a page names its
 * member in (`pageMemberHeader`) can only refuse the request, when the session's member is somebody else. Handlers
 * read {@link CurrentActor} and call `requireRole`. Writes from another site have already been refused (`SameOrigin` on the
 * whole API, and the same rule on /api/auth/* in `SignIn.route.ts`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Struct from "effect/Struct"
import type * as Types from "effect/Types"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import type * as HttpServerResponse from "effect/http/HttpServerResponse"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import * as Span from "@beep/observability/Span"

import { Ready, SessionState } from "@inventory/access-contract/Session/SessionState.read"
import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { TestAccountsOffer } from "@inventory/access-contract/Session/values/TestAccountsOffer.value"
import type { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import { OperatorMembership } from "@inventory/access-domain/People/OperatorMembership.port"
import { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import * as SessionHandlers from "@inventory/access-domain/Session/Session.handler"
import { signUpOfferOf } from "@inventory/access-domain/Session/SignUp.rules"
import type { NotSignedIn } from "@inventory/kernel/AccessError"
import { ActingOperator, CurrentActor } from "@inventory/kernel/Actor"
import { Identity } from "@inventory/kernel/Identity"
import { OrganizationRecords } from "@inventory/kernel/OrganizationRecords"
import { SessionLookup, SessionVerdict } from "@inventory/kernel/SessionLookup"
import { StorageUnavailable } from "@inventory/kernel/Storage"

import { authSettings } from "./Auth.config.ts"
import { SessionLookupLive } from "./SessionLookup.adapter.ts"
import { configuredProviders } from "./SocialSignIn.config.ts"
import { decodedSeededAccounts, testAccountPassword } from "./TestAccounts.config.ts"
import { ActingHeaders } from "./internal/actingHeaders.ts"
import { $I } from "./internal/identity.ts"
import { offlineOrigin, offlineRights } from "./internal/offlineScopes.ts"
import { requestSession, signedIn } from "./internal/signedIn.ts"
import { sessionRefused } from "./internal/storage.ts"

/**
 * Implements {@link Identity} using {@link SessionLookupLive}. The membership verdict supplies {@link CurrentActor}.
 * The lookup can fail with {@link NotSignedIn} (401) or {@link StorageUnavailable}.
 *
 * @category layers
 */
export const SessionIdentityLive: Layer.Layer<Identity, never, BetterAuth | MemberDirectory> = Layer.effect(
  Identity,
  Effect.gen(function* () {
    const sessions = yield* SessionLookup
    const records = yield* Effect.serviceOption(OrganizationRecords)
    return Identity.of(
      Effect.fn("Identity.provide")(function* (httpEffect): Effect.fn.Return<
        HttpServerResponse.HttpServerResponse,
        NotSignedIn | StorageUnavailable | Types.unhandled,
        HttpServerRequest.HttpServerRequest
      > {
        const request = yield* HttpServerRequest.HttpServerRequest
        // A request is judged on every call, so the verdict's expiry, which is to end a live read, is not read here.
        const verdict = yield* sessions.verdictOf(request.headers)
        // Ids only, never a name or an email: every span and log line inside the request carries who acted.
        const who = SessionVerdict.annotations(verdict)
        yield* Span.note(who)
        // Reported here, inside who acted, so a refusal's line or a defect's names them; the HTTP layer's own report
        // of the same failure, outside, finds it written and writes nothing.
        const provided = httpEffect.pipe(
          Effect.withErrorReporting,
          Effect.provideService(CurrentActor, verdict.member),
          Effect.provideService(ActingHeaders, { headers: new Headers(request.headers) }),
          Span.under(who),
          Span.logAnnotations(who)
        )
        const withOperator =
          verdict.operator || O.isSome(verdict.impersonator)
            ? provided.pipe(Effect.provideService(OperatorMembership, { held: true }))
            : provided
        const run = O.match(verdict.impersonator, {
          onNone: () => withOperator,
          onSome: (name) => withOperator.pipe(Effect.provideService(ActingOperator, { name }))
        })
        if (request.method === "GET" || request.method === "HEAD" || O.isNone(records)) return yield* run
        const answer = yield* records.value.write({ organizationId: verdict.member.organizationId, run })
        if (O.isNone(answer)) return yield* StorageUnavailable.make({ during: "Write" })
        return answer.value
      })
    )
  })
).pipe(Layer.provide(SessionLookupLive))

/**
 * The operation that returns a {@link SessionState} for one request.
 *
 * @see {@link Sessions} for the service that supplies this operation
 *
 * @category services
 */
export interface SessionsShape {
  /** The session answer for the request with these headers: who is signed in, where, and the sign-in features. */
  readonly state: (headers: Headers) => Effect.Effect<SessionState, StorageUnavailable>
}

/**
 * The browser's {@link SessionState} in one answer (`GET /api/v1/identity/session`): the Better Auth session, the
 * same membership rule as {@link SessionIdentityLive}, and the {@link SignInFeatures} enabled by the settings.
 * The test accounts are read from the database, so an unseeded one offers none.
 *
 * @see {@link SessionsShape} for the operation this service supplies
 *
 * @category services
 */
export class Sessions extends Context.Service<Sessions, SessionsShape>()($I.id("Sessions")) {
  /** Builds {@link Sessions} with the sign-in defaults {@link authSettings} selects for this stage. */
  static readonly layer = (build: {
    readonly production: boolean
    readonly postgresAuth?: boolean
    readonly trialPluginRoutes?: boolean
    readonly passkey?: boolean
    readonly authenticator?: boolean
    readonly emailCode?: boolean
    readonly profile?: O.Option<AccountEmail>
    readonly demoLinks?: boolean
    readonly sso?: boolean
    readonly offlineImport?: boolean
    readonly widgetSiteKey?: string | undefined
  }) =>
    Layer.effect(
      Sessions,
      Effect.gen(function* () {
        const auth = yield* BetterAuth
        const directory = yield* MemberDirectory
        const settings = yield* authSettings(build)
        const providers = configuredProviders(settings)
        const userIds = A.map(decodedSeededAccounts, (account) => account.userId)
        // These sign-in choices depend on this stage, so resolve them once for the lifetime of the layer.
        const enabled = (flag?: boolean) => (flag === true ? O.some(true) : O.none())
        const methods = {
          authenticator: enabled(build.authenticator),
          emailCode: enabled(build.emailCode),
          demoLinks: enabled(build.demoLinks),
          sso: enabled(build.sso),
          linkedAccounts: O.some(build.postgresAuth !== true),
          connectedApps: O.some(build.postgresAuth !== true || build.trialPluginRoutes === true)
        }
        const offered = build.offlineImport === true && O.isSome(offlineOrigin(settings))
        const state: SessionsShape["state"] = Effect.fn("Sessions.state")(function* (
          headers: Headers
        ): Effect.fn.Return<SessionState, StorageUnavailable> {
          // A stage with its own password for the test accounts never offers them in one click: the page would
          // have to hand that password to whoever opens it.
          const accounts = yield* settings.testAccounts && O.isNone(settings.testAccountPassword)
            ? directory.testAccounts(userIds).pipe(Effect.asSome)
            : Effect.succeedNone
          const session = yield* requestSession({ auth, headers }).pipe(sessionRefused)
          const profileVerification = O.fromUndefinedOr(build.profile).pipe(
            O.flatten,
            O.filter((recipient) =>
              O.exists(
                session,
                (found) => O.isNone(found.impersonatorName) && Redacted.value(found.email) === Redacted.value(recipient)
              )
            ),
            O.as(true)
          )
          const features = SignInFeatures.make({
            profileVerification,
            widgetSiteKey: O.fromUndefinedOr(build.widgetSiteKey),
            passkey:
              build.passkey === true ? O.map(settings.publicUrl, (site) => site.protocol === "https:") : O.none(),
            ...methods,
            googleClientId: O.map(providers.google, ({ clientId }) => clientId),
            discord: O.isSome(providers.discord),
            microsoft: O.map(providers.microsoft, () => true),
            testAccounts: O.map(accounts, (offered) =>
              TestAccountsOffer.make({ password: testAccountPassword, accounts: offered })
            ),
            pwnedPasswordCheck: settings.pwnedPasswordCheck,
            signUp: signUpOfferOf(settings.signUp)
          })
          const user = yield* signedIn(session)
          const answer = yield* SessionHandlers.sessionState({
            user,
            features,
            impersonatorName: O.flatMap(session, (current) => current.impersonatorName)
          }).pipe(Effect.provideService(MemberDirectory, directory))
          if (!SessionState.guards.Ready(answer)) return answer
          if (!offlineRights({ offered, session: answer, member: answer.actor }).prepare) return answer
          return Ready.make(
            Struct.assign(answer, {
              features: SignInFeatures.make(Struct.assign(answer.features, { offlineImport: O.some(true) }))
            })
          )
        })
        return Sessions.of({ state })
      })
    )
}
