/**
 * {@link trialSignIn} answers browser sign-in and directory requests on the dedicated authentication stage.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Base64 from "effect/encoding/Base64"

import type { D1Database } from "@cloudflare/workers-types"
import type { Pool } from "pg"

import type { BetterAuthShape, ResolvedAuth } from "@beep/better-auth/BetterAuth"
import { BetterAuth, McpBearerVerdict } from "@beep/better-auth/BetterAuth"
import type { BetterAuthSettings } from "@beep/better-auth/BetterAuthConfig"
import { BetterAuthError, BetterAuthOperation } from "@beep/better-auth/BetterAuthError"
import type { AuthSession } from "@beep/better-auth/BetterAuthSession"
import { AuthSecret, resolveAuthSecret } from "@beep/better-auth/BetterAuthSession"
import { D1 } from "@beep/d1/D1"

import type { SignInCodeDeliveryShape } from "@inventory/access-domain/Session/SignInCodeDelivery.port"
import { passwordToVerify } from "@inventory/access-domain/Session/StagePassword.rules"
import { OrganizationId } from "@inventory/kernel/Ids"
import { Invariant } from "@inventory/kernel/Invariant"

import { AccessAdaptersD1 } from "./Access.host.ts"
import { accountRecovery } from "./AccountRecovery.config.ts"
import { agentAccess } from "./AgentAuth.config.ts"
import type { AuthPluginDeclaration } from "./AuthComposition.config.ts"
import { AuthStore, composeAuth } from "./AuthComposition.config.ts"
import { authRules } from "./AuthOptions.config.ts"
import { authPlugins } from "./AuthPlugins.config.ts"
import { withAuthReference } from "./AuthReference.config.ts"
import { captureDirectoryIntent, directoryPlugins } from "./DirectoryHandoff.adapter.ts"
import { McpItemSource } from "./McpItems.http.ts"
import { testAccountPassword } from "./TestAccounts.config.ts"
import {
  postgresDatabaseOver,
  trialBrowserDatabase,
  trialBrowserDatabaseLayer,
  trialDirectoryDatabase
} from "./TrialPostgres.config.ts"
import { authStartup } from "./internal/authStartup.ts"
import { protectOrganizationWrites } from "./internal/protectOrganizationWrites.ts"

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
  "/api/auth/two-factor/generate-backup-codes",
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
  "/api/auth/change-password",
  "/api/auth/sign-out"
])

/**
 * Non-creating browser prefixes served on every PostgreSQL stage (such as staging), keeping D1's `organization` and
 * `user` foreign keys intact: organization reads/updates/teams/roles and API key management stay available while
 * organization creation and deletion stay blocked by {@link closedPaths}.
 */
const browserPrefixes = ["/api/auth/organization/", "/api/auth/api-key/"]

/**
 * Every PostgreSQL stage serves OAuth, MCP and device authorization under these prefixes, along with
 * discovery metadata. {@link agentPaths} adds the exact device and JWT key set paths so agents can obtain
 * the scopes required by knowledge routes.
 */
const agentPrefixes = ["/api/auth/mcp/", "/api/auth/oauth2/", "/api/auth/device/", "/.well-known/"]
const agentPaths = HashSet.fromIterable(["/api/auth/jwks", "/api/auth/device"])

/**
 * On the integration stage, `AUTH_TRIAL_PLUGIN_ROUTES` enables these prefixes and {@link pluginPaths}
 * for OpenAPI, admin, the session token, Agent Auth and the three Stripe proof endpoints.
 * Sign-up stays closed. {@link closedPaths} excludes organization creation and deletion.
 */
const pluginPrefixes = [
  "/api/auth/open-api/",
  "/api/auth/admin/",
  "/api/auth/agent/",
  "/api/auth/capability/",
  "/api/auth/host/"
]
const pluginPaths = HashSet.fromIterable([
  "/api/auth/token",
  "/api/auth/agent-configuration",
  "/api/auth/subscription/upgrade",
  "/api/auth/subscription/list",
  "/api/auth/stripe/webhook"
])

/**
 * Organization deletion stays off site-wide until every organization-scoped inventory table is audited and protected.
 * Organization creation stays closed on PostgreSQL stages because inventory's D1 foreign keys anchor organizations in
 * D1, while `/api/auth/organization/update` is reopened because {@link trialBrowserDatabase} reads and writes
 * `organization` rows on PostgreSQL together and `member` reads and writes both stay on D1.
 *
 * decision: the-trial-reopens-organization-update-only
 */
const closedPaths = HashSet.fromIterable(["/api/auth/organization/delete", "/api/auth/organization/create"])

/** Exact paths and allowed prefixes for the route matcher built by {@link listed}. */
interface RouteList {
  readonly paths: HashSet.HashSet<string>
  readonly prefixes: ReadonlyArray<string>
}

/** Matches an exact path or any prefix in the supplied {@link RouteList}. */
const listed =
  (list: RouteList) =>
  (path: string): boolean =>
    HashSet.has(list.paths, path) || A.some(list.prefixes, (prefix) => Str.startsWith(prefix)(path))

const browserRoute = listed({ paths: browserPaths, prefixes: browserPrefixes })
const agentRoute = listed({ paths: agentPaths, prefixes: agentPrefixes })
const pluginRoute = listed({ paths: pluginPaths, prefixes: pluginPrefixes })

/**
 * Rejects {@link closedPaths} first. Browser routes matched by {@link browserRoute} and grant routes matched
 * by {@link agentRoute} are available on every stage. Only {@link pluginRoute} depends on `pluginRoutes`.
 */
const servedPaths = (pluginRoutes: boolean) => (path: string) =>
  !HashSet.has(closedPaths, path) && (browserRoute(path) || agentRoute(path) || (pluginRoutes && pluginRoute(path)))

/** The SCIM directory routes, which the directory driver answers. */
const isDirectoryPath = Str.startsWith("/api/auth/scim/v2/")

/** The single sign-on routes. */
const isSsoPath = (path: string) => path === "/api/auth/sign-in/sso" || Str.startsWith("/api/auth/sso/")(path)

/**
 * Accepts SCIM routes matched by {@link isDirectoryPath}, single sign-on routes matched by {@link isSsoPath},
 * and the browser, grant and plugin routes allowed by {@link servedPaths}.
 */
const isServed = (pluginRoutes: boolean) => (path: string) =>
  isDirectoryPath(path) || isSsoPath(path) || servedPaths(pluginRoutes)(path)

/** A request that changed the directory: an accepted write, not a read. */
const isDirectoryWrite = (input: { readonly request: Request; readonly response: Response }) =>
  input.response.ok && input.request.method !== "GET" && input.request.method !== "HEAD"

const notServed = () => new Response(null, { status: 404 })
const retryShortly = () => new Response(null, { status: 503, headers: R.singleton("retry-after", "1") })

const trialApiSecret = ({
  keys,
  random
}: {
  readonly keys: BetterAuthSettings
  readonly random: SecureRandom.SecureRandom["Service"]
}) =>
  Effect.fromResult(resolveAuthSecret(keys)).pipe(
    Effect.catchTag("BetterAuthConfigError", (failure) => Effect.die(Invariant.make({ message: failure.message }))),
    Effect.flatMap(
      AuthSecret.match({
        Configured: ({ secret }) => Effect.succeed(secret),
        Ephemeral: () => random.randomBytes(32).pipe(Effect.map((bytes) => Redacted.make(Base64.encode(bytes))))
      })
    )
  )

/**
 * For browser requests, {@link trialBrowserDatabase} keeps `member` on D1 and other models on PostgreSQL.
 * {@link BetterAuth} runs the SCIM plugin from {@link directoryPlugins} through {@link trialDirectoryDatabase},
 * whose adapter reads sessions from the directory session view.
 * Before acknowledging a directory write, it calls {@link captureDirectoryIntent} to hold each pending revision
 * for review. The capture runs in a context that includes {@link AccessAdaptersD1}. A failed handoff returns a
 * retryable error while both Workers withhold the pending grant.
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
  /**
   * The integration stage's own switch enables {@link pluginPaths} and {@link pluginPrefixes}
   * and tells the stage to check passwords against HIBP.
   */
  readonly pluginRoutes: boolean
  /** Item reader used by {@link agentAccess} for Agent Auth capability execution when mounted beside Catalog imports. */
  readonly agentItems?: Layer.Layer<McpItemSource>
}) =>
  Layer.effect(
    BetterAuth,
    Effect.gen(function* () {
      const { settings, operators, providers, usernames, oneTap, billing, dub, keys } = yield* authStartup({
        production: input.production,
        postgresAuth: true,
        stripeTrial: input.pluginRoutes
      })
      // As on D1: a stage with its own test-account password refuses the repository's, which the seeded accounts'
      // hashes hold. Staging keeps that rule when its accounts move to PostgreSQL; a stage without one (the
      // integration stage) verifies what was typed, as before.
      const verifiedPassword = O.some((typed: string) =>
        passwordToVerify({
          stage: O.map(settings.testAccountPassword, Redacted.value),
          repository: testAccountPassword,
          typed
        })
      )
      const builtAgentItems = yield* O.fromUndefinedOr(input.agentItems).pipe(
        O.map(Layer.build),
        Effect.transposeOption
      )
      const agent = agentAccess({
        readItems: O.map(builtAgentItems, (context) => Context.get(context, McpItemSource).list)
      })
      const browserPlugins = {
        passkeySite: O.filter(settings.publicUrl, (site: URL) => site.protocol === "https:"),
        challenge: input.challenge,
        usernames,
        signInCodes: input.delivery,
        directory: O.none(),
        agent
      }
      /**
       * The browser driver combines {@link trialBrowserDatabase} over the pool and D1 binding with outbound codes
       * and the browser's plugins.
       */
      const browserParts = (pool: Pool) => ({
        database: trialBrowserDatabase({ pool, binding: input.d1 }),
        outbound: input.delivery,
        plugins: {
          ...browserPlugins,
          recovery: accountRecovery({ pool, operators })
        },
        reference: input.pluginRoutes
      })
      /**
       * The directory driver uses the PostgreSQL directory tables through {@link trialDirectoryDatabase}
       * and the SCIM plugin from {@link directoryPlugins} alone.
       */
      const directoryParts = (pool: Pool) => ({
        database: trialDirectoryDatabase(pool),
        outbound: O.none(),
        plugins: {
          passkeySite: O.none(),
          challenge: O.none(),
          usernames: O.none(),
          signInCodes: O.none(),
          directory: input.credential.pipe(directoryPlugins, O.some)
        },
        reference: false
      })
      const composeOptions = (args: {
        readonly resolved: Pick<ResolvedAuth, "baseURL" | "issuer" | "secureCookies">
        readonly outbound: O.Option<SignInCodeDeliveryShape>
        readonly plugins: {
          readonly recovery?: AuthPluginDeclaration
          readonly agent?: AuthPluginDeclaration
          readonly passkeySite: O.Option<URL>
          readonly challenge: O.Option<AuthPluginDeclaration>
          readonly usernames: O.Option<never> | typeof usernames
          readonly signInCodes: O.Option<SignInCodeDeliveryShape>
          readonly directory: O.Option<AuthPluginDeclaration>
        }
        readonly reference: boolean
      }) => {
        const rules = authRules({
          baseURL: args.resolved.baseURL,
          secureCookies: args.resolved.secureCookies,
          rateLimit: true,
          pwnedPasswordCheck: input.pluginRoutes || settings.pwnedPasswordCheck,
          canCreateOrganization: settings.organizationCreation.canCreateOrganization,
          mayCreateAccount: O.some(() => false),
          passwordToVerify: verifiedPassword,
          backgroundTasks: O.none(),
          outbound: args.outbound,
          providers
        })
        const composed = composeAuth({
          rules,
          store: AuthStore.Enum.Postgres,
          declared: authPlugins({
            ...args.plugins,
            operators,
            issuer: args.resolved.issuer,
            oneTap,
            billing,
            dub
          })
        })
        return args.reference ? withAuthReference(composed) : composed
      }
      const make = ({ pool, directory }: { readonly pool: Pool; readonly directory: boolean }) => {
        const parts = directory ? directoryParts(pool) : browserParts(pool)
        return BetterAuth.layer(keys, (resolved: ResolvedAuth) =>
          composeOptions({
            resolved,
            outbound: parts.outbound,
            plugins: parts.plugins,
            reference: parts.reference
          })
        ).pipe(Layer.provide(postgresDatabaseOver(parts.database)))
      }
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
      const endpoint: BetterAuthShape["endpoint"] = () => "unknown"
      const resolved = BetterAuth.publicSettings(keys)
      const publicOrigin: BetterAuthShape["publicOrigin"] = resolved.baseURL
      const browserDatabase = trialBrowserDatabaseLayer({
        connection: input.connection,
        database: Effect.succeed(input.d1)
      })
      const randomContext = yield* Layer.build(SecureRandom.layerWebCrypto)
      const random = Context.get(randomContext, SecureRandom.SecureRandom)
      const apiSecret = yield* trialApiSecret({ keys, random })
      const apiContext = yield* Layer.build(
        BetterAuth.sessionsFrom({
          ...composeOptions({ resolved, outbound: input.delivery, plugins: browserPlugins, reference: false }),
          secret: apiSecret
        }).pipe(Layer.provide(browserDatabase))
      )
      const apiAuth = Context.get(apiContext, BetterAuth)
      const api: BetterAuthShape["api"] = apiAuth.api
      const authority = Layer.merge(AccessAdaptersD1, SecureRandom.layerWebCrypto).pipe(
        Layer.provideMerge(Layer.succeedContext(apiContext)),
        Layer.provideMerge(D1.layer({ db: input.d1 }))
      )
      const services = yield* Layer.build(authority)
      type McpBearer = NonNullable<BetterAuthShape["mcpBearer"]>
      type BearerOptions = Parameters<McpBearer["verify"]>[1]
      type ConsentQuery = Parameters<McpBearer["consentStands"]>[0]

      const browserAuth = Effect.fn("Trial.browserAuth")(function* (): Effect.fn.Return<
        BetterAuthShape,
        BetterAuthError,
        Scope.Scope
      > {
        const pool = yield* input.connection
        return yield* authFor({ pool, directory: false })
      })
      /**
       * Each read and write opens the browser driver for its own request, as `session` does: a Worker cannot carry a
       * PostgreSQL connection from one request into another, and a row read through a connection the first request
       * opened hangs the later request until the runtime cancels it.
       */
      const perRequest = <A>(
        use: (opened: BetterAuthShape["adapter"]) => Effect.Effect<A, BetterAuthError>
      ): Effect.Effect<A, BetterAuthError> =>
        browserAuth().pipe(
          Effect.flatMap((browser) => use(browser.adapter)),
          Effect.scoped
        )
      const adapter: BetterAuthShape["adapter"] = {
        findOne: (query) => perRequest((opened) => opened.findOne(query)),
        findMany: (query) => perRequest((opened) => opened.findMany(query)),
        count: (query) => perRequest((opened) => opened.count(query)),
        createOne: (write) => perRequest((opened) => opened.createOne(write))
      }
      const session: BetterAuthShape["session"] = Effect.fn("Trial.session")(function* (
        headers: Headers
      ): Effect.fn.Return<O.Option<AuthSession>, BetterAuthError, Scope.Scope> {
        const browser = yield* browserAuth()
        return yield* browser.session(headers)
      }, Effect.scoped)
      const verifyMcp = Effect.fn("Trial.mcpVerify")(function* (check: {
        readonly request: Request
        readonly options: BearerOptions
      }): Effect.fn.Return<McpBearerVerdict, BetterAuthError, Scope.Scope> {
        const browser = yield* browserAuth()
        return yield* O.fromUndefinedOr(browser.mcpBearer).pipe(
          O.match({
            onNone: () => Effect.succeed(McpBearerVerdict.Rejected({ response: notServed() })),
            onSome: (bearer) => bearer.verify(check.request, check.options)
          })
        )
      }, Effect.scoped)
      const consentStands = Effect.fn("Trial.mcpConsentStands")(function* (
        query: ConsentQuery
      ): Effect.fn.Return<boolean, BetterAuthError, Scope.Scope> {
        const browser = yield* browserAuth()
        return yield* O.fromUndefinedOr(browser.mcpBearer).pipe(
          O.match({
            onNone: () => Effect.succeed(false),
            onSome: (bearer) => bearer.consentStands(query)
          })
        )
      }, Effect.scoped)
      const mcpBearer: BetterAuthShape["mcpBearer"] = {
        issuer: resolved.issuer,
        verify: dual(2, (request: Request, options: BearerOptions) => verifyMcp({ request, options })),
        consentStands
      }
      /**
       * Capture each pending directory revision for admin review with {@link captureDirectoryIntent}
       * before acknowledging a write.
       */
      const directoryCaptured = Effect.fn("Trial.directoryCaptured")(
        function* (pool: Pool): Effect.fn.Return<boolean, never, BetterAuth | SecureRandom.SecureRandom> {
          const pending = yield* Effect.promise(() =>
            pool.query<{ readonly id: string }>(
              `SELECT id FROM "directoryLink" WHERE "connectionId"=$1 AND "organizationId"=$2
                  AND applied <> revision ORDER BY id`,
              ["prairie-directory", "org_prairie"]
            )
          )
          const receipts = yield* Effect.forEach(
            pending.rows,
            ({ id }) =>
              Effect.exit(
                captureDirectoryIntent({ pool, bindingId: id, organizationId: OrganizationId.make("org_prairie") })
              ),
            { concurrency: 1 }
          )
          return A.every(receipts, Exit.isSuccess)
        },
        Effect.provideContext(services),
        Effect.exit,
        Effect.map((exit) => Exit.isSuccess(exit) && exit.value)
      )
      /**
       * For a successful directory response other than GET or HEAD, wait for {@link captureDirectoryIntent}
       * to capture each pending revision. Return a retryable 503 if capture fails.
       */
      const settled = (input: {
        readonly pool: Pool
        readonly directory: boolean
        readonly request: Request
        readonly response: Response
      }) =>
        input.directory && isDirectoryWrite(input)
          ? Effect.map(directoryCaptured(input.pool), (captured) => (captured ? input.response : retryShortly()))
          : Effect.succeed(input.response)
      const unguarded: BetterAuthShape["handle"] = Effect.fn("Trial.handle")(function* (
        request: Request
      ): Effect.fn.Return<Response, BetterAuthError, Scope.Scope> {
        const path = new URL(request.url).pathname
        if (!isServed(input.pluginRoutes)(path)) return notServed()
        const directory = isDirectoryPath(path)
        const pool = yield* input.connection
        const auth = yield* authFor({ pool, directory })
        const response = yield* auth.handle(request)
        return yield* settled({ pool, directory, request, response })
      }, Effect.scoped)
      // The request opens the selected driver. Until then there is no registered route to report. Every PostgreSQL
      // stage grants agents their tokens, so every one verifies them.
      const handle: BetterAuthShape["handle"] = protectOrganizationWrites({
        database: input.d1,
        adapter,
        handle: unguarded,
        session
      })
      return BetterAuth.of({ publicOrigin, handle, endpoint, session, api, adapter, mcpBearer })
    })
  )
