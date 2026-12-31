/**
 * {@link SignInRoute} serves the Better Auth instance built by {@link signIn} at `/api/auth/*` beside the app's HTTP API.
 *
 * **Details**
 *
 * Handlers read `CurrentActor` from the session resolved by the identity adapter. The app's cross-site rule
 * refuses writes from other origins before Better Auth checks origin and CSRF.
 *
 * @packageDocumentation
 */

import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as Headers from "effect/http/Headers"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { D1Database } from "@cloudflare/workers-types"

import type { BetterAuthLayerOptions, BetterAuthShape } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"
import type { AuthBackgroundTasks } from "@beep/better-auth/Hooks"
import * as Span from "@beep/observability/Span"

import type { MemberDirectory } from "@inventory/access-domain/Session/MemberDirectory.port"
import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { mayCreateAccount } from "@inventory/access-domain/Session/SignUp.rules"
import { passwordToVerify } from "@inventory/access-domain/Session/StagePassword.rules"
import { CrossSiteRequest } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"
import { RequestSource } from "@inventory/kernel/SameOrigin"

import { AuthStore, composeAuth } from "./AuthComposition.config.ts"
import { authDatabaseOver } from "./AuthDatabase.config.ts"
import type { ProfileVerification } from "./AuthOptions.config.ts"
import { authRules } from "./AuthOptions.config.ts"
import { authPlugins } from "./AuthPlugins.config.ts"
import { testAccountPassword } from "./TestAccounts.config.ts"
import type { WorkspaceLinks } from "./WorkspaceLinks.config.ts"
import { authStartup } from "./internal/authStartup.ts"
import { offlineHandler } from "./internal/offlineAccess.ts"
import { profileVerification } from "./internal/profileVerification.ts"
import { protectOrganizationWrites } from "./internal/protectOrganizationWrites.ts"

/**
 * The site's own address when it is a local HTTPS site (a `*.localhost` origin, as `bun run dev` serves it), which
 * serves passkeys with no review mailbox: an agent's signing page needs a person's passkey on the local site too.
 *
 * **Details**
 *
 * A hosted D1 site still serves passkeys only with its review mailbox; a plain `http:` address never does, since
 * WebAuthn needs a secure origin.
 *
 * @category getters
 */
export const localPasskeySite = (address: O.Option<URL>): O.Option<URL> =>
  O.filter(address, (url) => url.protocol === "https:" && Str.endsWith(".localhost")(url.hostname))

/**
 * Builds the Worker's {@link BetterAuth} layer with the D1 adapter from {@link authDatabaseOver}.
 * In production a missing or short
 * `BETTER_AUTH_SECRET` stops the Worker (`BetterAuthConfigError`): sessions signed with a guessable key can be forged.
 * In development `bun run dev` has written one into `.dev.vars`; without it a random one is made, and sessions then end
 * whenever the dev server restarts.
 *
 * @category layers
 */
export const signIn = (options: {
  readonly database: D1Database
  readonly production: boolean
  /** The Worker's `waitUntil`, so Better Auth's work after an answer is not cut off. Absent in tests. */
  readonly backgroundTasks: O.Option<AuthBackgroundTasks>
  /** Off only in tests that sign in many times from one address. */
  readonly rateLimit: boolean
  /**
   * A configured delivery enables emailed codes and invitations. With none, the code routes stay closed.
   */
  readonly signInCodes: O.Option<SignInCodeDeliveryShape>
  /** Enable {@link profileVerification} for one signed-in account without enabling other email flows. */
  readonly profile?: O.Option<ProfileVerification>
  /** Only the configured review site supplies a delivery boundary and a founding authority. */
  readonly demo?: O.Option<WorkspaceLinks>
  /**
   * Serve Better Auth's OpenAPI document at /api/auth/open-api/generate-schema (AuthReference.config.ts), for the
   * API reference page: a development build only, where that page is. Off, the route answers 404.
   */
  readonly configureReference: (options: BetterAuthLayerOptions) => BetterAuthLayerOptions
}) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const { settings, operators, providers, usernames, oneTap, billing, dub, keys } = yield* authStartup({
        production: options.production
      })
      const demo = O.fromUndefinedOr(options.demo).pipe(
        O.flatten,
        O.filter(({ site }) =>
          O.exists(settings.publicUrl, (url) => url.protocol === "https:" && url.origin === site.origin)
        )
      )
      const profile = O.fromUndefinedOr(options.profile).pipe(
        O.flatten,
        O.filter(
          ({ origin }) => O.isNone(options.signInCodes) && O.exists(settings.publicUrl, (url) => url.origin === origin)
        ),
        O.map(profileVerification),
        O.toArray
      )
      return BetterAuth.layer(keys, (resolved) => {
        const built = authRules({
          baseURL: resolved.baseURL,
          // Secure cookies in a production build, unless the configured address is plain http (a private network
          // without TLS: a browser drops a Secure cookie there, and nobody could sign in); and under
          // `bun run dev:https` once BETTER_AUTH_URL names its https address.
          secureCookies: resolved.secureCookies,
          pwnedPasswordCheck: settings.pwnedPasswordCheck,
          mayCreateAccount: O.some((email) => mayCreateAccount(settings.signUp, email)),
          passwordToVerify: O.some((typed) =>
            passwordToVerify({
              stage: O.map(settings.testAccountPassword, Redacted.value),
              repository: testAccountPassword,
              typed
            })
          ),
          backgroundTasks: options.backgroundTasks,
          rateLimit: options.rateLimit,
          outbound: options.signInCodes,
          providers
        })
        // The plugins declared to run on both stores; one that needs PostgreSQL is left out here.
        const composed = composeAuth({
          rules: built,
          store: AuthStore.Enum.D1,
          declared: [
            ...profile,
            ...authPlugins({
              passkeySite: demo.pipe(
                O.map(({ site }) => site),
                O.orElse(() => localPasskeySite(settings.publicUrl))
              ),
              demo,
              challenge: O.none(),
              usernames,
              signInCodes: options.signInCodes,
              directory: O.none(),
              issuer: resolved.issuer,
              operators,
              oneTap,
              billing,
              dub
            })
          ]
        })
        return options.configureReference(composed)
      }).pipe(
        Layer.provide(authDatabaseOver(Effect.succeed(options.database))),
        Layer.flatMap((context) => {
          const auth = Context.get(context, BetterAuth)
          const handle: BetterAuthShape["handle"] = protectOrganizationWrites({
            handle: auth.handle,
            session: auth.session,
            database: options.database
          })
          return context.pipe(Context.add(BetterAuth, Struct.assign(auth, { handle })), Layer.succeedContext)
        })
      )
    })
  )

/**
 * The answer the app's own API gives a cross-site write ({@link CrossSiteRequest}), so the browser reads both alike: built
 * with the error's own constructor and encoded by its schema, never typed out by hand.
 */
const refused = HttpServerResponse.schemaJson(CrossSiteRequest)(CrossSiteRequest.make({}), { status: 403 }).pipe(
  Effect.catchTag("HttpBodyError", () =>
    Effect.die(Invariant.make({ message: "The 403 for a cross-site sign-in request did not encode" }))
  )
)

/**
 * The SSO plugin's assertion consumer service. An identity provider posts its SAML assertion here from its own site:
 * that is the POST binding, so the browser always says cross-site. The plugin checks the assertion's signature and
 * its relay state, which stands in for the cross-site rule on this one route.
 */
const samlAssertion = /^\/api\/auth\/sso\/saml2\/sp\/acs\/[A-Za-z0-9_-]+$/

const isSamlAssertion = (request: HttpServerRequest.HttpServerRequest) =>
  request.method === "POST" && O.exists(HttpServerRequest.toURL(request), (url) => samlAssertion.test(url.pathname))

/**
 * The HTTP API router serves Better Auth at `/api/auth/*`. {@link RequestSource} checks the origin of writes.
 * `isSamlAssertion` identifies the one exception, an identity provider posting a SAML assertion.
 *
 * @category layers
 */
export const SignInRoute = BetterAuth.route({
  basePath: "/api/auth",
  guard: dual(
    2,
    Effect.fn("SignIn.guard")(function* (
      request: HttpServerRequest.HttpServerRequest,
      publicOrigin: O.Option<string>
    ): Effect.fn.Return<O.Option<HttpServerResponse.HttpServerResponse>> {
      if (isSamlAssertion(request)) return O.none()
      const encoded: RequestSource.Encoded = {
        method: request.method,
        ...R.getSomes({
          fetchSite: Headers.get(request.headers, "sec-fetch-site"),
          origin: Headers.get(request.headers, "origin")
        }),
        own: [
          ...HttpServerRequest.toURL(request).pipe(
            O.map((url) => url.origin),
            O.toArray
          ),
          ...O.toArray(publicOrigin)
        ]
      }
      // The method and the headers are the sender's: one the source's schema refuses (a method of over 16
      // characters, say) is refused as a request from another site, never answered as our fault.
      const read = yield* RequestSource.decodeEffect(encoded).pipe(Effect.option)
      if (O.isNone(read)) {
        yield* Effect.logWarning("Refused a sign-in request whose method or origin could not be read")
        const unread = yield* refused
        return O.some(unread)
      }
      const source = read.value
      if (RequestSource.allows(source)) return O.none()
      yield* Effect.logWarning("Refused a sign-in request from another site").pipe(
        Span.logAnnotations(RequestSource.said(source))
      )
      const answer = yield* refused
      return O.some(answer)
    })
  )
})

/**
 * Mount the signed membership check a prepared browser asks for.
 *
 * **Gotchas**
 *
 * It answers where new browsers are no longer offered it as well: a person who was removed must still be told so, and
 * one with an unfinished file must be able to finish it.
 *
 * @category layers
 */
export const offlineAccessRoute = (site: {
  /** Whether a browser may be prepared. */
  readonly offered: boolean
  /** Whether this server also serves the inventory feed. */
  readonly feed: boolean
}) =>
  HttpRouter.use(
    Effect.fnUntraced(function* (
      router: HttpRouter.HttpRouter
    ): Effect.fn.Return<void, never, BetterAuth | MemberDirectory> {
      const handler = yield* offlineHandler(site)
      if (O.isSome(handler)) yield* router.add("POST", "/api/auth/offline-import", handler.value)
    })
  )
