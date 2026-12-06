/**
 * Better Auth as an Effect service: built once per isolate from the host's settings and options, its HTTP handler,
 * and a typed session lookup. What Better Auth is configured to do (roles, hooks, rate limits, cookies) is the host's;
 * the secret policy, the spans and the error channel are this driver's.
 *
 * **Details**
 *
 * Every call into Better Auth is a span (`BetterAuth.handle`, `BetterAuth.session`) carrying the endpoint and the
 * answer's status, never an email, a password or a cookie.
 *
 * The site supplies a database adapter to the minimal Better Auth runtime.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as Layer from "effect/Layer"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Base64 from "effect/encoding/Base64"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { Auth, BetterAuthOptions } from "better-auth"
import { betterAuth } from "better-auth/minimal"
import type { JWK } from "jose"
import { createLocalJWKSet, decodeProtectedHeader, jwtVerify } from "jose"

import type { SpanAttributes } from "@beep/observability/Keys"
import * as Span from "@beep/observability/Span"

import type { BetterAuthSettings } from "./BetterAuth.config.ts"
import { BetterAuthConfigError, BetterAuthError, BetterAuthInvariant } from "./BetterAuth.errors.ts"
import type { AuthSession } from "./BetterAuth.schema.ts"
import {
  AuthDriverOptions,
  AuthEndpoint,
  AuthSecret,
  RoutePath,
  authSessionOf,
  resolveAuthSecret
} from "./BetterAuth.schema.ts"
import { $I } from "./internal/identity.ts"

/** An HTTP error response is a defect on the server or a refusal by status. */
const responseOutcome = ({ status }: { readonly status: number }): SpanAttributes => {
  const outcome = { "http.response.status_code": status }
  if (status >= 500) return { ...outcome, "app.outcome": "Defect", "error.type": "BetterAuthError" }
  return { ...outcome, "app.outcome": status >= 400 ? "Refused" : "Ok" }
}

/** A sign-in write is logged once, by its endpoint's template and response status. */
const answeredWrite = ({
  method,
  endpoint,
  status
}: {
  readonly method: string
  readonly endpoint: AuthEndpoint
  readonly status: number
}) =>
  method === "GET" || method === "HEAD"
    ? Effect.void
    : Span.line("Auth request answered", {
        "auth.endpoint": endpoint,
        "http.request.method": Span.httpMethod(method),
        ...responseOutcome({ status })
      })

/** The mounted route records the final outcome. Its selected driver supplies the registered template. */
const MountedEndpoint = Context.Reference<O.Option<MutableRef.MutableRef<AuthEndpoint>>>($I.id("MountedEndpoint"), {
  defaultValue: O.none
})

const handlerFailure = Effect.logError("Better Auth could not answer an /api/auth request").pipe(
  Effect.annotateLogs("error.type", "BetterAuthError")
)

const handleOutcome = <E, R>(self: Effect.Effect<Response, E, R>): Effect.Effect<Response, E, R> =>
  self.pipe(
    Span.outcome(),
    Span.after<Response>(responseOutcome),
    Effect.tapError(() => Span.note({ "app.outcome": "Defect", "error.type": "BetterAuthError" }))
  )

/**
 * The issuer used when no public origin is configured. Loopback HTTP is the only non-HTTPS resource the MCP plugin
 * accepts, and it is the audience the development tokens carry.
 *
 * @category constants
 */
export const loopbackIssuer = "http://127.0.0.1"

/**
 * What the driver resolved from the settings, handed to the host's options: the secret to sign with, the public
 * origin (none: each request's own), the origin that signs MCP tokens (the public origin, or the loopback issuer
 * without one), and whether cookies are Secure (a production build, or an `https:` address).
 *
 * @category models
 */
export interface ResolvedAuth {
  readonly secret: Redacted.Redacted<string>
  readonly baseURL: O.Option<string>
  readonly issuer: string
  readonly secureCookies: boolean
}

/** A random secret for a development process: 32 bytes from the platform's crypto, with a warning. */
const ephemeralSecret = Effect.fn("BetterAuth.ephemeralSecret")(function* (): Effect.fn.Return<
  Redacted.Redacted<string>,
  never,
  SecureRandom.SecureRandom
> {
  const random = yield* SecureRandom.SecureRandom
  const bytes = yield* random.randomBytes(32)
  yield* Effect.logWarning(
    "BETTER_AUTH_SECRET is not set: using a random one, so sessions end when the server restarts."
  )
  return Redacted.make(Base64.encode(bytes))
})

const parseUrl = S.decodeUnknownOption(S.URLFromString)

interface TraceRoute {
  readonly template: AuthEndpoint
  readonly methods: ReadonlyArray<string>
  readonly trailingSlash: boolean
  readonly path: string
  readonly segments: ReadonlyArray<string>
}

/** Match only SDK-supplied templates. The request suffix is used for matching and never emitted. */
const endpointTemplate: {
  (
    routes: ReadonlyArray<TraceRoute>,
    basePath: string,
    skipTrailingSlashes: boolean
  ): (request: Request) => AuthEndpoint
  (request: Request, routes: ReadonlyArray<TraceRoute>, basePath: string, skipTrailingSlashes: boolean): AuthEndpoint
} = dual(
  4,
  (request: Request, routes: ReadonlyArray<TraceRoute>, basePath: string, skipTrailingSlashes: boolean): AuthEndpoint =>
    parseUrl(request.url).pipe(
      O.filter(({ pathname }) => Str.startsWith(`${basePath}/`)(pathname)),
      O.map(({ pathname }) => Str.slice(Str.length(basePath))(pathname)),
      O.filter((suffix) => !Str.includes("//")(suffix)),
      O.flatMap((suffix) => O.map(RoutePath.decodeOption(suffix), (path) => ({ suffix, path }))),
      O.flatMap(({ suffix, path }) => {
        const trailingSlash = Str.endsWith("/")(suffix)
        const segments = Str.split("/")(path)
        const candidates = A.filter(routes, ({ methods }) => A.contains(methods, request.method))
        return A.findFirst(candidates, (route) => route.path === path).pipe(
          O.orElse(() =>
            A.findFirst(
              candidates,
              ({ segments: parts }) =>
                A.length(parts) === A.length(segments) &&
                A.every(A.zip(parts, segments), ([part, segment]) =>
                  Str.startsWith(":")(part) ? Str.isNonEmpty(segment) : part === segment
                )
            )
          ),
          O.filter((route) => skipTrailingSlashes || route.trailingSlash === trailingSlash),
          O.map((route) => route.template)
        )
      }),
      O.match({ onNone: () => "unknown", onSome: identity })
    )
)

export type McpBearerVerdict = Data.TaggedEnum<{
  readonly Verified: { readonly claims: Readonly<Record<string, unknown>> }
  readonly Rejected: { readonly response: Response }
}>

/**
 * A verified MCP access token, or the response that refuses it.
 *
 * @category models
 */
export const McpBearerVerdict = Data.taggedEnum<McpBearerVerdict>()

/** The adapter's row read, as Better Auth types it for every options type. */
type FindMany = Awaited<Auth["$context"]>["adapter"]["findMany"]

/**
 * The part of a started auth instance's context the MCP check reads: its database adapter's row read, for the stored
 * key set and the consent rows.
 *
 * **Details**
 *
 * The context of any instance `betterAuth` starts fits, whatever options built it.
 *
 * @category models
 */
export interface GrantStore {
  readonly adapter: { readonly findMany: FindMany }
}

/**
 * What a bearer access token must show to be accepted: who signed it, the resource it names, and the scope it grants.
 *
 * @category models
 */
export interface McpTokenRules {
  readonly issuer: string
  readonly audience: string
  readonly scope: string
}

/**
 * The person, client and organization one consent row ties together.
 *
 * @category models
 */
export interface McpConsent {
  readonly userId: string
  readonly clientId: string
  readonly referenceId: string
}

const bearerChallenge = (status: 401 | 403): Response =>
  Response.json(
    { error: status === 401 ? "invalid_token" : "insufficient_scope" },
    { status, headers: { "www-authenticate": "Bearer" } }
  )

const rejected = (status: 401 | 403): McpBearerVerdict =>
  McpBearerVerdict.Rejected({ response: bearerChallenge(status) })

/** One row of the key set's table: the public key it stores, the row's id, and when the key stops signing. */
class StoredKey extends S.Opaque<StoredKey, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.pipe(
      S.annotateKey({ description: "The row's id, the key's name when the key has none" }),
      S.OptionFromOptionalKey
    ),
    publicKey: S.fromJsonString(
      S.Struct({
        kty: S.String.pipe(S.optionalKey),
        alg: S.String.pipe(S.optionalKey),
        use: S.String.pipe(S.optionalKey),
        kid: S.String.pipe(S.optionalKey),
        crv: S.String.pipe(S.optionalKey),
        x: S.String.pipe(S.optionalKey),
        y: S.String.pipe(S.optionalKey),
        n: S.String.pipe(S.optionalKey),
        e: S.String.pipe(S.optionalKey),
        pub: S.String.pipe(S.optionalKey)
      })
    ).pipe(S.annotateKey({ description: "The public key as JSON text: the members a signature check reads" })),
    expiresAt: S.Unknown.pipe(
      S.annotateKey({ description: "When the key stops signing: a Date or date text; anything else never ends" }),
      S.optionalKey
    )
  }).pipe($I.annotate("StoredKey", { description: "One row of the key set's table, read as a public key" }))
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)

  /** The row's public key, named by the row's id when the key itself carries no `kid`. */
  static readonly jwk = (row: StoredKey): JWK =>
    O.match(row.id, {
      onNone: () => row.publicKey,
      onSome: (kid) => (P.isString(row.publicKey.kid) ? row.publicKey : { ...row.publicKey, kid })
    })
}

const expiryMillis = (expiresAt: unknown): number => {
  if (expiresAt instanceof Date) return expiresAt.getTime()
  if (typeof expiresAt === "string") return Date.parse(expiresAt)
  return Number.NaN
}

const decodeHeader = O.liftThrowable(decodeProtectedHeader)

const isAccessToken = (token: string): boolean => O.exists(decodeHeader(token), (header) => header.typ === "at+jwt")

/** The scopes a token's `scope` claim grants: none when the claim is not text. */
const grantedScopes = (scope: unknown): ReadonlyArray<string> =>
  P.isString(scope) ? Str.split(" ")(scope) : A.empty<string>()

/** The token of an `Authorization` header: the `Bearer` scheme in any case, then the token, trimmed and not empty. */
const BearerToken = S.String.check(S.isPattern(/^bearer /i)).pipe(
  S.decodeTo(
    S.Trim.check(S.isNonEmpty()),
    SchemaTransformation.transform({
      decode: Str.slice(Str.length("bearer ")),
      encode: (token: string) => `Bearer ${token}`
    })
  ),
  $I.annotate("BearerToken", { description: "The token an Authorization header carries under the Bearer scheme" })
)

const decodeBearerToken = S.decodeOption(BearerToken)

const bearerToken = (request: Request): O.Option<string> =>
  O.flatMap(O.fromNullishOr(request.headers.get("authorization")), decodeBearerToken)

/**
 * Verifies one bearer access token against the auth instance's key set: signature, issuer, audience, expiry, the
 * `at+jwt` type and the required scope.
 *
 * @category programs
 */
export const verifyMcpAccessToken = Effect.fn("BetterAuth.verifyMcpAccessToken")(function* (check: {
  readonly grants: GrantStore
  readonly token: string
  readonly rules: McpTokenRules
}): Effect.fn.Return<McpBearerVerdict, BetterAuthError> {
  if (!isAccessToken(check.token)) return rejected(401)
  const rows = yield* Effect.tryPromise({
    try: () => check.grants.adapter.findMany<unknown>({ model: "jwks" }),
    catch: BetterAuthError.fromOperationError("Handle")
  })
  const instant = yield* DateTime.now
  const now = DateTime.toEpochMillis(instant)
  const keys = O.fromNullishOr(rows).pipe(
    O.map((found) => {
      const stored = A.getSomes(A.map(found, (row) => StoredKey.decodeUnknownOption(row)))
      const live = A.filter(stored, (row) => {
        const expires = expiryMillis(row.expiresAt)
        return Number.isNaN(expires) || expires > now
      })
      return A.map(live, StoredKey.jwk)
    }),
    O.filter((found) => A.isReadonlyArrayNonEmpty(found))
  )
  if (O.isNone(keys)) return rejected(401)
  const verified = yield* Effect.tryPromise({
    try: () =>
      jwtVerify(check.token, createLocalJWKSet({ keys: A.copy(keys.value) }), {
        issuer: check.rules.issuer,
        audience: check.rules.audience
      }),
    catch: () => "unverified"
  }).pipe(Effect.option)
  if (O.isNone(verified)) return rejected(401)
  if (!A.contains(grantedScopes(verified.value.payload.scope), check.rules.scope)) return rejected(403)
  return McpBearerVerdict.Verified({ claims: { ...verified.value.payload } })
})

/**
 * Whether a consent row still ties this user, client and organization together.
 *
 * @category predicates
 */
export const oauthConsentStands = Effect.fn("BetterAuth.oauthConsentStands")(function* (check: {
  readonly grants: GrantStore
  readonly consent: McpConsent
}): Effect.fn.Return<boolean, BetterAuthError> {
  const rows = yield* Effect.tryPromise({
    try: () =>
      check.grants.adapter.findMany<unknown>({
        model: "oauthConsent",
        where: [
          { field: "userId", value: check.consent.userId },
          { field: "clientId", value: check.consent.clientId },
          { field: "referenceId", value: check.consent.referenceId }
        ]
      }),
    catch: BetterAuthError.fromOperationError("Handle")
  })
  return O.exists(O.fromNullishOr(rows), A.isReadonlyArrayNonEmpty)
})

/**
 * The MCP bearer check of one auth instance: a request's token verified against the stored key set, and whether a
 * consent row still stands.
 *
 * @category models
 */
export interface McpBearer {
  /** The origin that signs MCP tokens: the public origin, or the loopback issuer without one. */
  readonly issuer: string
  /** Verifies the bearer token a request carries against the rules, or gives the response that refuses it. */
  readonly verify: {
    (rules: McpTokenRules): (request: Request) => Effect.Effect<McpBearerVerdict, BetterAuthError>
    (request: Request, rules: McpTokenRules): Effect.Effect<McpBearerVerdict, BetterAuthError>
  }
  /** Whether the consent row is still stored. */
  readonly consentStands: (consent: McpConsent) => Effect.Effect<boolean, BetterAuthError>
}

/**
 * Better Auth for one isolate: its HTTP handler, the session lookup, and the MCP bearer check when the site mounts it.
 *
 * @category services
 */
export interface BetterAuthShape {
  /** Answers one /api/auth request with Better Auth's handler. */
  readonly handle: (request: Request) => Effect.Effect<Response, BetterAuthError>
  /** The SDK's registered template for this request, or "unknown" when none matches. */
  readonly endpoint: (request: Request) => AuthEndpoint
  /** The session these headers carry, or none for nobody. */
  readonly session: (headers: Headers) => Effect.Effect<O.Option<AuthSession>, BetterAuthError>
  /**
   * The origin of the address people open the app at, when one is configured. Behind a proxy the Worker sees its
   * own address, not that one, so a cross-site check is told it.
   */
  readonly publicOrigin: O.Option<string>
  /**
   * Verifies an MCP access token and reads whether its consent row is still stored. Present on the site's auth
   * instance. Absent on a test double that only reads sessions.
   */
  readonly mcpBearer?: McpBearer
}

/**
 * Better Auth for one isolate: its HTTP handler and a session lookup.
 *
 * @category services
 */
export class BetterAuth extends Context.Service<BetterAuth, BetterAuthShape>()($I.id("BetterAuth")) {
  /**
   * Better Auth from the settings and the host's options. In production a missing or short secret fails with
   * `BetterAuthConfigError`; in development a random one is made and a warning logged. A setup Better Auth cannot
   * start (its database adapter or a plugin throws) fails with `BetterAuthError`, operation `Start`.
   */
  static readonly layer: {
    /**
     * Data-first. Supply the host settings and options callback together.
     *
     * **Example** (Build a layer with per-request origins)
     *
     * ```ts
     * import { BetterAuth } from "@beep/better-auth/BetterAuth"
     * import { BetterAuthSettings } from "@beep/better-auth/BetterAuthConfig"
     * import * as Layer from "effect/Layer"
     * import * as O from "effect/Option"
     * import * as Redacted from "effect/Redacted"
     *
     * const settings = BetterAuthSettings.make({ production: false })
     * const layer = BetterAuth.layer(settings, ({ baseURL, secret }) => ({
     *   baseURL: O.getOrUndefined(baseURL),
     *   secret: Redacted.value(secret)
     * }))
     * Layer.isLayer(layer)
     * // => true
     * ```
     */
    (
      settings: BetterAuthSettings,
      options: (resolved: ResolvedAuth) => BetterAuthOptions
    ): Layer.Layer<BetterAuth, BetterAuthConfigError | BetterAuthError>
    /**
     * Data-last. Bind the options callback before choosing the host settings.
     *
     * **Example** (Reuse the host options across deployments)
     *
     * ```ts
     * import { BetterAuth } from "@beep/better-auth/BetterAuth"
     * import { BetterAuthSettings } from "@beep/better-auth/BetterAuthConfig"
     * import * as Layer from "effect/Layer"
     * import * as Redacted from "effect/Redacted"
     *
     * const forSettings = BetterAuth.layer(({ secret, secureCookies }) => ({
     *   secret: Redacted.value(secret),
     *   advanced: { useSecureCookies: secureCookies }
     * }))
     * const development = forSettings(BetterAuthSettings.make({ production: false }))
     * const production = forSettings(BetterAuthSettings.make({ production: true }))
     * const layers = [Layer.isLayer(development), Layer.isLayer(production)]
     * layers
     * // => [true, true]
     * ```
     */
    (
      options: (resolved: ResolvedAuth) => BetterAuthOptions
    ): (settings: BetterAuthSettings) => Layer.Layer<BetterAuth, BetterAuthConfigError | BetterAuthError>
  } = dual(
    2,
    (
      settings: BetterAuthSettings,
      options: (resolved: ResolvedAuth) => BetterAuthOptions
    ): Layer.Layer<BetterAuth, BetterAuthConfigError | BetterAuthError> =>
      Layer.effect(
        BetterAuth,
        Effect.gen(function* () {
          const choice = yield* Effect.fromResult(resolveAuthSecret(settings))
          const secret = yield* AuthSecret.match(choice, {
            Configured: ({ secret }) => Effect.succeed(secret),
            Ephemeral: ephemeralSecret
          })
          const publicOrigin: BetterAuthShape["publicOrigin"] = O.map(settings.publicUrl, (url) => url.origin)
          // Settled once, where the settings enter: every MCP token is signed and checked against this origin.
          const issuer = O.match(settings.publicUrl, { onNone: () => loopbackIssuer, onSome: (url) => url.origin })
          const auth = betterAuth(
            options({
              secret,
              baseURL: publicOrigin,
              issuer,
              secureCookies: O.match(settings.publicUrl, {
                onNone: () => settings.production,
                onSome: (url) => url.protocol === "https:"
              })
            })
          )
          // Better Auth starts its database adapter and plugins when it is made, in a Promise it awaits only on the
          // first request. A setup that cannot start fails here, so the Worker does not report itself ready.
          const started = yield* Effect.tryPromise({
            try: () => auth.$context,
            catch: BetterAuthError.fromOperationError("Start")
          })
          // The options read back are the ones `options(...)` gave it just above.
          const { basePath, skipTrailingSlashes } = yield* AuthDriverOptions.decodeEffect(auth.options).pipe(
            Effect.catchTag("SchemaError", () =>
              Effect.die(BetterAuthInvariant.make({ message: "The options given to Better Auth did not read back" }))
            )
          )
          const tracePrefix = parseUrl(auth.options.baseURL).pipe(
            O.flatMap(({ pathname }) => RoutePath.decodeOption(pathname)),
            O.filter(Str.isNonEmpty),
            O.match({ onNone: () => basePath, onSome: identity })
          )
          const routes = A.filterMap(
            R.values(auth.api),
            Filter.fromPredicateOption((endpoint): O.Option<TraceRoute> => {
              if (!P.hasProperty(endpoint, "path") || !AuthEndpoint.is(endpoint.path)) return O.none()
              const { options: routing } = endpoint
              if (
                P.hasProperty(routing, "metadata") &&
                P.hasProperty(routing.metadata, "SERVER_ONLY") &&
                routing.metadata.SERVER_ONLY === true
              )
                return O.none()
              const { method } = routing
              return O.map(RoutePath.decodeOption(endpoint.path), (path) => ({
                template: endpoint.path,
                methods: A.isArray(method) ? method : [method],
                trailingSlash: Str.endsWith("/")(endpoint.path),
                path,
                segments: Str.split("/")(path)
              }))
            })
          )

          const endpoint: BetterAuthShape["endpoint"] = endpointTemplate(routes, tracePrefix, skipTrailingSlashes)
          const handle: BetterAuthShape["handle"] = Effect.fn("BetterAuth.handle")(function* (
            request: Request
          ): Effect.fn.Return<Response, BetterAuthError> {
            const template = endpoint(request)
            const mounted = yield* MountedEndpoint
            if (O.isSome(mounted)) MutableRef.set(mounted.value, template)
            yield* Span.note({
              "auth.endpoint": template,
              "http.request.method": Span.httpMethod(request.method)
            })
            const response = yield* Effect.tryPromise({
              try: () => auth.handler(request),
              catch: BetterAuthError.fromOperationError("Handle")
            }).pipe(
              Effect.catchTag("BetterAuthError", (failure) =>
                auth.options.onAPIError?.throw === true
                  ? Effect.as(handlerFailure, new Response(null, { status: 500, statusText: "Internal Server Error" }))
                  : Effect.fail(failure)
              )
            )
            if (O.isNone(mounted)) {
              yield* answeredWrite({ method: request.method, endpoint: template, status: response.status })
            }
            return response
          }, handleOutcome)
          const session: BetterAuthShape["session"] = Effect.fn("BetterAuth.session")(function* (
            headers: Headers
          ): Effect.fn.Return<O.Option<AuthSession>, BetterAuthError> {
            const answer = yield* Effect.tryPromise({
              try: () => auth.api.getSession({ headers }),
              catch: BetterAuthError.fromOperationError("Session")
            })
            const found = yield* authSessionOf(answer).pipe(BetterAuthError.mapError("Session"))
            yield* Span.note({ "auth.signed_in": O.isSome(found) })
            return found
          }, Span.outcome())
          const verify: McpBearer["verify"] = dual(
            2,
            (request: Request, rules: McpTokenRules): Effect.Effect<McpBearerVerdict, BetterAuthError> =>
              O.match(bearerToken(request), {
                onNone: () => Effect.succeed(rejected(401)),
                onSome: (token) => verifyMcpAccessToken({ grants: started, token, rules })
              })
          )
          const consentStands: McpBearer["consentStands"] = (consent) =>
            oauthConsentStands({ grants: started, consent })
          const mcpBearer: BetterAuthShape["mcpBearer"] = { issuer, verify, consentStands }
          return BetterAuth.of({ publicOrigin, handle, endpoint, session, mcpBearer })
        }).pipe(Effect.withSpan("BetterAuth.layer"))
      ).pipe(Layer.provide(SecureRandom.layerWebCrypto))
  )

  /**
   * Mounts Better Auth's handler for every method under `basePath` on the router. `guard` runs first and may answer
   * instead (a cross-site refusal); otherwise the request goes to Better Auth.
   */
  static readonly route = (options: {
    readonly basePath: `/${string}`
    readonly guard: {
      (
        publicOrigin: O.Option<string>
      ): (
        request: HttpServerRequest.HttpServerRequest
      ) => Effect.Effect<O.Option<HttpServerResponse.HttpServerResponse>>
      (
        request: HttpServerRequest.HttpServerRequest,
        publicOrigin: O.Option<string>
      ): Effect.Effect<O.Option<HttpServerResponse.HttpServerResponse>>
    }
  }): Layer.Layer<never, never, HttpRouter.HttpRouter | BetterAuth> =>
    HttpRouter.use(
      Effect.fn("BetterAuth.mountRoute")(function* (router): Effect.fn.Return<void, never, BetterAuth> {
        const auth = yield* BetterAuth
        yield* router.add(
          "*",
          `${options.basePath}/*`,
          Effect.fn("BetterAuth.route")(
            function* (
              request: HttpServerRequest.HttpServerRequest
            ): Effect.fn.Return<HttpServerResponse.HttpServerResponse> {
              const refused = yield* options.guard(request, auth.publicOrigin)
              if (O.isSome(refused)) {
                yield* answeredWrite({ method: request.method, endpoint: "unknown", status: refused.value.status })
                return refused.value
              }
              // In a Worker the request came as a web `Request`, which `toWeb` hands back as it is: it cannot fail here.
              const web = yield* HttpServerRequest.toWeb(request).pipe(
                Effect.catch(() =>
                  Effect.die(BetterAuthInvariant.make({ message: "An /api/auth request was not a web request" }))
                )
              )
              // Better Auth answers a refusal itself; one that rejects failed on our side (its database, say). Answered as
              // a 503 with no body, which the form explains. Log the driver tag, since its cause can carry request data.
              const endpoint = MutableRef.make(auth.endpoint(web))
              const response = yield* auth.handle(web).pipe(
                Effect.provideService(MountedEndpoint, O.some(endpoint)),
                Effect.map(HttpServerResponse.fromWeb),
                Effect.catchTag("BetterAuthError", () =>
                  Effect.as(handlerFailure, HttpServerResponse.empty({ status: 503 }))
                )
              )
              const template = MutableRef.get(endpoint)
              yield* Span.note({ "auth.endpoint": template })
              yield* answeredWrite({ method: web.method, endpoint: template, status: response.status })
              return response
            },
            Span.outcome(),
            Span.after<HttpServerResponse.HttpServerResponse>(responseOutcome)
          )
        )
      })
    )
}
