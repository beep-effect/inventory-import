/**
 * Serve Better Auth at `/api/auth/*` beside the app's HTTP API. The path belongs to Better Auth's browser contract.
 *
 * **Details**
 *
 * Handlers read `CurrentActor` from the session resolved by the identity adapter. The app's cross-site rule
 * refuses writes from other origins before Better Auth checks origin and CSRF.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as Headers from "effect/http/Headers"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2"
import type { D1Database } from "@cloudflare/workers-types"
import type { BetterAuthOptions } from "better-auth"

import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuthSettings } from "@beep/better-auth/BetterAuthConfig"
import type { AuthBackgroundTasks } from "@beep/better-auth/Hooks"
import * as Span from "@beep/observability/Span"

import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { mayCreateAccount } from "@inventory/access-domain/Session/SignUp.rules"
import { passwordToVerify } from "@inventory/access-domain/Session/StagePassword.rules"
import { UsernameDirectory } from "@inventory/access-domain/Username/UsernameDirectory.port"
import { CrossSiteRequest } from "@inventory/kernel/AccessError"
import { Invariant } from "@inventory/kernel/Invariant"
import { RequestSource } from "@inventory/kernel/SameOrigin"

import { namedOperators } from "./AccountRecovery.config.ts"
import { authSettings } from "./Auth.config.ts"
import { AuthStore, composeAuth } from "./AuthComposition.config.ts"
import { authAdapterOptions, authDatabase } from "./AuthDatabase.config.ts"
import { authOptions } from "./AuthOptions.config.ts"
import { authPlugins } from "./AuthPlugins.config.ts"
import { configuredDub } from "./DubLead.config.ts"
import { configuredBilling } from "./OrganizationBilling.config.ts"
import { configuredProviders, googleOneTap } from "./SocialSignIn.config.ts"
import { testAccountPassword } from "./TestAccounts.config.ts"

/**
 * Better Auth for this Worker, on the D1 binding, from the sign-in settings. In production a missing or short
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
   * Where sign-in codes go, or none to offer no sign-in by code. The deployed Worker passes none until the
   * integration stage's provider is approved; tests and a local run pass the synthetic mailbox.
   */
  readonly signInCodes: O.Option<SignInCodeDeliveryShape>
  /**
   * Serve Better Auth's OpenAPI document at /api/auth/open-api/generate-schema (AuthReference.config.ts), for the
   * API reference page: a development build only, where that page is. Off, the route answers 404.
   */
  readonly configureReference: (options: BetterAuthOptions) => BetterAuthOptions
}) =>
  Layer.unwrap(
    Effect.gen(function* () {
      const registry = yield* Effect.serviceOption(UsernameDirectory)
      const operators = yield* namedOperators
      const settings = yield* authSettings({ production: options.production })
      const providers = configuredProviders(settings)
      const organizationBillingPlugin = yield* configuredBilling({
        secretKey: settings.stripeSecretKey,
        webhookSecret: settings.stripeWebhookSecret
      }).pipe(
        // A half-configured billing is a setting refused at start: the Worker does not serve without it.
        Effect.catchTag("BillingSecretsIncomplete", (failure) =>
          Effect.die(Invariant.make({ message: failure.message }))
        )
      )
      const context = yield* Effect.context()
      return BetterAuth.layer(
        BetterAuthSettings.make({
          secret: settings.secret,
          publicUrl: settings.publicUrl,
          production: options.production
        }),
        (resolved) => {
          const built = authOptions({
            database: drizzleAdapter(authDatabase(options.database), authAdapterOptions),
            secret: resolved.secret,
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
            logContext: context,
            providers
          })
          // The plugins declared to run on both stores; one that needs PostgreSQL is left out here.
          const composed = composeAuth({
            rules: built,
            store: AuthStore.Enum.D1,
            declared: authPlugins({
              passkeySite: O.none(),
              challenge: O.none(),
              usernames: O.map(registry, ({ client }) => client),
              signInCodes: options.signInCodes,
              directory: O.none(),
              issuer: resolved.issuer,
              operators,
              oneTap: googleOneTap(providers.google),
              billing: organizationBillingPlugin,
              dub: configuredDub(settings.dubToken)
            })
          })
          return options.configureReference(composed)
        }
      )
    })
  )

/**
 * The answer the app's own API gives a cross-site write (`CrossSiteRequest`), so the browser reads both alike: built
 * with the error's own constructor and encoded by its schema, never typed out by hand.
 */
const refused = HttpServerResponse.schemaJson(CrossSiteRequest)(CrossSiteRequest.make({}), { status: 403 }).pipe(
  Effect.catchTag("HttpBodyError", () =>
    Effect.die(Invariant.make({ message: "The 403 for a cross-site sign-in request did not encode" }))
  )
)

/**
 * Better Auth's endpoints at /api/auth/*, served by the same router as the HttpApi, behind the cross-site rule.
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
