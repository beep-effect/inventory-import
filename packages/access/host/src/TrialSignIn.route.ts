/**
 * Browser sign-in and directory requests on the dedicated authentication stage.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { drizzleAdapter } from "@better-auth/drizzle-adapter/relations-v2"
import type { D1Database } from "@cloudflare/workers-types"
import type { Pool } from "pg"

import type { BetterAuthShape, ResolvedAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuthSettings } from "@beep/better-auth/BetterAuthConfig"
import { BetterAuthError, BetterAuthOperation } from "@beep/better-auth/BetterAuthError"
import type { AuthSession } from "@beep/better-auth/BetterAuthSession"
import { D1 } from "@beep/d1/D1"

import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { UsernameDirectory } from "@inventory/access-domain/Username/UsernameDirectory.port"

import { AccessAdaptersD1 } from "./Access.host.ts"
import { accountRecovery, namedOperators } from "./AccountRecovery.config.ts"
import { authSettings } from "./Auth.config.ts"
import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { AuthStore, composeAuth } from "./AuthComposition.config.ts"
import { authOptions } from "./AuthOptions.config.ts"
import { authPlugins } from "./AuthPlugins.config.ts"
import { withAuthReference } from "./AuthReference.config.ts"
import { applyDirectoryIntent, directoryPlugins } from "./DirectoryHandoff.adapter.ts"
import { configuredProviders, googleOneTap } from "./SocialSignIn.config.ts"
import { directoryAdapterOptions, trialBrowserDatabase, trialDatabase } from "./TrialPostgres.config.ts"

/** Browser operations used by the existing-account trial. Access owns the product roster. */
const browserPaths = HashSet.fromIterable([
  "/api/auth/get-session",
  "/api/auth/browser-handoff/start",
  "/api/auth/browser-handoff/redeem",
  "/api/auth/organization/set-active",
  "/api/auth/sign-in/email",
  "/api/auth/sign-in/social",
  "/api/auth/callback/google",
  "/api/auth/callback/microsoft",
  "/api/auth/one-tap/callback",
  "/api/auth/sign-in/username",
  "/api/auth/username/claim",
  "/api/auth/username/current",
  "/api/auth/email-otp/send-verification-otp",
  "/api/auth/email-otp/verify-email",
  "/api/auth/email-otp/request-password-reset",
  "/api/auth/email-otp/reset-password",
  "/api/auth/email-otp/request-email-change",
  "/api/auth/email-otp/change-email",
  "/api/auth/organization/invite-member",
  "/api/auth/sign-in/email-otp",
  "/api/auth/passkey/generate-register-options",
  "/api/auth/passkey/verify-registration",
  "/api/auth/passkey/generate-authenticate-options",
  "/api/auth/passkey/verify-authentication",
  "/api/auth/passkey/list-user-passkeys",
  "/api/auth/passkey/delete-passkey",
  "/api/auth/authenticator/settings",
  "/api/auth/two-factor/enable",
  "/api/auth/two-factor/verify-totp",
  "/api/auth/two-factor/verify-backup-code",
  "/api/auth/account-recovery/activity",
  "/api/auth/account-recovery/reset",
  "/api/auth/account-recovery/review",
  "/api/auth/admin/ban-user",
  "/api/auth/admin/unban-user",
  "/api/auth/admin/revoke-user-session",
  "/api/auth/admin/revoke-user-sessions",
  "/api/auth/admin/impersonate-user",
  "/api/auth/admin/stop-impersonating",
  "/api/auth/browser-accounts/list",
  "/api/auth/browser-accounts/remember",
  "/api/auth/browser-accounts/select",
  "/api/auth/browser-accounts/remaining",
  "/api/auth/browser-accounts/continue",
  "/api/auth/browser-accounts/remove",
  "/api/auth/list-sessions",
  "/api/auth/revoke-session",
  "/api/auth/revoke-sessions",
  "/api/auth/sign-out"
])

/**
 * The plugin routes the integration stage serves when its own config turns them on (`AUTH_TRIAL_PLUGIN_ROUTES`):
 * OpenAPI, teams and defined roles, admin, OAuth and MCP with the JWT key set, API keys, and the password routes HIBP
 * guards. Sign-up and the reset by link stay closed.
 */
const pluginPrefixes = [
  "/api/auth/open-api/",
  "/api/auth/organization/",
  "/api/auth/admin/",
  "/api/auth/mcp/",
  "/api/auth/oauth2/",
  "/api/auth/.well-known/",
  "/api/auth/api-key/"
]
const pluginPaths = HashSet.fromIterable(["/api/auth/jwks", "/api/auth/token", "/api/auth/change-password"])

/** The browser list always; the plugin routes too while the stage's switch is on. */
const servedPaths = (pluginRoutes: boolean) => (path: string) =>
  HashSet.has(browserPaths, path) ||
  (pluginRoutes && (HashSet.has(pluginPaths, path) || A.some(pluginPrefixes, (prefix) => Str.startsWith(prefix)(path))))

/**
 * Runs the installed SCIM plugin against the session view and applies acknowledged directory writes through
 * D1 Access. A failed handoff returns a retryable error while both Workers withhold the pending grant.
 *
 * @category layers
 */
export const trialSignIn = (input: {
  readonly connection: Effect.Effect<Pool, never, Scope.Scope>
  readonly d1: D1Database
  readonly credential: Redacted.Redacted<string>
  readonly delivery: O.Option<SignInCodeDeliveryShape>
  readonly challenge: O.Option<AuthPluginDeclaration>
  readonly production: boolean
  /** The integration stage's own switch: serve the plugin routes and check passwords against HIBP. */
  readonly pluginRoutes: boolean
}) =>
  Layer.effect(
    BetterAuth,
    Effect.gen(function* () {
      const logContext = yield* Effect.context()
      const registry = yield* Effect.serviceOption(UsernameDirectory)
      const operators = yield* namedOperators
      const settings = yield* authSettings({ production: input.production })
      const providers = configuredProviders(settings)
      const keys = BetterAuthSettings.make({
        secret: settings.secret,
        publicUrl: settings.publicUrl,
        production: input.production
      })
      const authority = Layer.merge(AccessAdaptersD1, SecureRandom.layerWebCrypto).pipe(
        Layer.provideMerge(D1.layer({ db: input.d1 }))
      )
      const services = yield* Layer.build(authority)
      const make = ({ pool, directory }: { readonly pool: Pool; readonly directory: boolean }) =>
        BetterAuth.layer(keys, (resolved: ResolvedAuth) => {
          const rules = authOptions({
            database: directory
              ? drizzleAdapter(trialDatabase(pool), directoryAdapterOptions)
              : trialBrowserDatabase({ pool, binding: input.d1 }),
            secret: resolved.secret,
            baseURL: resolved.baseURL,
            secureCookies: resolved.secureCookies,
            rateLimit: true,
            pwnedPasswordCheck: input.pluginRoutes,
            mayCreateAccount: O.some(() => false),
            passwordToVerify: O.none(),
            backgroundTasks: O.none(),
            outbound: directory ? O.none() : input.delivery,
            logContext,
            providers
          })
          const composed = composeAuth({
            rules,
            store: AuthStore.Enum.Postgres,
            declared: authPlugins({
              ...(directory ? {} : { recovery: accountRecovery({ pool, operators }) }),
              operators,
              passkeySite: O.filter(settings.publicUrl, (site: URL) => !directory && site.protocol === "https:"),
              challenge: directory ? O.none() : input.challenge,
              usernames: directory ? O.none() : O.map(registry, ({ client }) => client),
              signInCodes: directory ? O.none() : input.delivery,
              directory: directory ? input.credential.pipe(directoryPlugins, O.some) : O.none(),
              issuer: resolved.issuer,
              oneTap: googleOneTap(providers.google)
            })
          })
          return input.pluginRoutes && !directory ? withAuthReference(composed) : composed
        })
      const authFor = (target: Parameters<typeof make>[0]) =>
        Layer.build(make(target)).pipe(
          Effect.mapBoth({
            onSuccess: (context) => Context.get(context, BetterAuth),
            onFailure: () =>
              BetterAuthError.make({
                operation: BetterAuthOperation.Enum.Start,
                cause: "Trial authentication could not start"
              })
          })
        )
      const session: BetterAuthShape["session"] = Effect.fn("Trial.session")(function* (
        headers: Headers
      ): Effect.fn.Return<O.Option<AuthSession>, BetterAuthError, Scope.Scope> {
        const pool = yield* input.connection
        const browser = yield* authFor({ pool, directory: false })
        return yield* browser.session(headers)
      }, Effect.scoped)
      const handle: BetterAuthShape["handle"] = Effect.fn("Trial.handle")(function* (
        request: Request
      ): Effect.fn.Return<Response, BetterAuthError, Scope.Scope> {
        const path = new URL(request.url).pathname
        const directory = Str.startsWith("/api/auth/scim/v2/")(path)
        const sso = path === "/api/auth/sign-in/sso" || Str.startsWith("/api/auth/sso/")(path)
        if (!directory && !sso && !servedPaths(input.pluginRoutes)(path)) return new Response(null, { status: 404 })
        const pool = yield* input.connection
        const auth = yield* authFor({ pool, directory })
        const response = yield* auth.handle(request)
        if (!directory || !response.ok || request.method === "GET" || request.method === "HEAD") return response
        const applied = yield* Effect.gen(function* () {
          const pending = yield* Effect.promise(() =>
            pool.query<{ readonly id: string }>(
              `SELECT id FROM "directoryLink" WHERE "connectionId"=$1 AND "organizationId"=$2
                  AND applied <> revision ORDER BY id`,
              ["prairie-directory", "org_prairie"]
            )
          )
          const receipts = yield* Effect.forEach(
            pending.rows,
            ({ id }) => Effect.exit(applyDirectoryIntent({ pool, bindingId: id })),
            {
              concurrency: 1
            }
          )
          return A.every(receipts, Exit.isSuccess)
        }).pipe(Effect.provideContext(services), Effect.exit)
        return Exit.isSuccess(applied) && applied.value
          ? response
          : new Response(null, { status: 503, headers: { "retry-after": "1" } })
      }, Effect.scoped)
      const publicOrigin: BetterAuthShape["publicOrigin"] = O.map(settings.publicUrl, (url) => url.origin)
      // The request opens the selected driver. Until then there is no registered route to report.
      const endpoint: BetterAuthShape["endpoint"] = () => "unknown"
      return BetterAuth.of({ publicOrigin, handle, endpoint, session })
    })
  )
