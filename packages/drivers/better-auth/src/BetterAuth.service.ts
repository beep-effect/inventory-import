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
import * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"
import * as Base64 from "effect/encoding/Base64"
import * as HttpRouter from "effect/http/HttpRouter"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"

import type { BetterAuthApi } from "@alchemy.run/better-auth/ApiProxy"
import type { AuthOptions, BetterAuthProps } from "@alchemy.run/better-auth/BetterAuth"
import { BetterAuth as AlchemyBetterAuth } from "@alchemy.run/better-auth/BetterAuth"
import type { DatabaseInput, DatabaseService } from "@alchemy.run/better-auth/Database"
import { Database as AuthDatabase } from "@alchemy.run/better-auth/Database"
import { Memory } from "@alchemy.run/better-auth/Memory"
import { apiKey } from "@better-auth/api-key"
import { makeExecutionMemo } from "alchemy/Runtime/ExecutionMemo"
import { RuntimeContext } from "alchemy/RuntimeContext"
import type { Auth, InferAPI } from "better-auth"
import type { Statements } from "better-auth/plugins/access"
import { createAccessControl } from "better-auth/plugins/access"
import { organization } from "better-auth/plugins/organization"
import { defaultRoles, defaultStatements } from "better-auth/plugins/organization/access"
import { createLocalJWKSet, decodeProtectedHeader, jwtVerify } from "jose"

import type { SpanAttributes } from "@beep/observability/Keys"
import * as Span from "@beep/observability/Span"

import type { BetterAuthSettings } from "./BetterAuth.config.ts"
import type { BetterAuthApiError } from "./BetterAuth.errors.ts"
import { BetterAuthConfigError, BetterAuthError, BetterAuthInvariant } from "./BetterAuth.errors.ts"
import {
  makeHookBoundary,
  makeHookRuntime,
  withHookBoundaryEffect,
  wrapApiWithHookBoundary
} from "./BetterAuth.hook.ts"
import type { AuthSession } from "./BetterAuth.schema.ts"
import {
  AuthDriverOptions,
  AuthEndpoint,
  AuthSecret,
  RoutePath,
  StoredSigningKey,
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
  readonly Verified: { readonly claims: R.ReadonlyRecord<string, unknown> }
  readonly Rejected: { readonly response: Response }
}>

/**
 * A verified MCP access token, or the response that refuses it.
 *
 * @category models
 */
export const McpBearerVerdict = Data.taggedEnum<McpBearerVerdict>()

type LayerAuth = Auth<AuthOptions<BetterAuthProps>>

/** The auth instance's stored key set and consent rows, as the MCP check reads them. */
type GrantStore = Pick<Auth, "$context"> | Pick<LayerAuth, "$context">

/** The issuer, audience and scope a bearer token must carry. */
interface BearerAudience {
  readonly issuer: string
  readonly audience: string
  readonly scope: string
}

/** What one bearer check is asked: the token, and the issuer, audience and scope it must carry. */
interface BearerCheck extends BearerAudience {
  readonly token: string
}

/** Whose consent row is asked for: the user, the client and the organization it names. */
interface ConsentQuery {
  readonly userId: string
  readonly clientId: string
  readonly referenceId: string
}

const rejected = (status: 401 | 403): McpBearerVerdict =>
  McpBearerVerdict.Rejected({
    response: Response.json(
      { error: status === 401 ? "invalid_token" : "insufficient_scope" },
      { status, headers: R.singleton("www-authenticate", "Bearer") }
    )
  })

const readStoredKey = S.decodeUnknownOption(StoredSigningKey)

type RawAdapter = Awaited<Auth["$context"]>["adapter"]
type RawFindOneQuery = Parameters<RawAdapter["findOne"]>[0]
type RawFindManyQuery = Parameters<RawAdapter["findMany"]>[0]

/**
 * A single field predicate passed to Better Auth's database adapter.
 *
 * @category models
 */
export type BetterAuthWhere = RawFindOneQuery["where"][number]

/**
 * Read-only access to Better Auth's configured database adapter inside the driver's boundary.
 *
 * @category models
 */
export interface BetterAuthReadAdapter {
  readonly findOne: (query: {
    readonly model: string
    readonly where: ReadonlyArray<BetterAuthWhere>
    readonly select?: ReadonlyArray<string> | undefined
    readonly join?: RawFindOneQuery["join"] | undefined
  }) => Effect.Effect<O.Option<unknown>, BetterAuthError>
  readonly findMany: (query: {
    readonly model: string
    readonly where?: ReadonlyArray<BetterAuthWhere> | undefined
    readonly limit?: number | undefined
    readonly select?: ReadonlyArray<string> | undefined
    readonly sortBy?:
      | {
          readonly field: string
          readonly direction: "asc" | "desc"
        }
      | undefined
    readonly offset?: number | undefined
    readonly join?: RawFindManyQuery["join"] | undefined
  }) => Effect.Effect<ReadonlyArray<unknown>, BetterAuthError>
  readonly count: (query: {
    readonly model: string
    readonly where?: ReadonlyArray<BetterAuthWhere> | undefined
  }) => Effect.Effect<number, BetterAuthError>
}

/**
 * Better Auth's configured database adapter inside the driver's boundary: its reads, and one bounded write that adds
 * a row under the id it is given only when no row holds that id.
 *
 * @see {@link BetterAuthReadAdapter} for the reads alone
 * @category models
 */
export interface BetterAuthAdapter extends BetterAuthReadAdapter {
  /**
   * Adds `data` to `model` under `data.id` when no row of `model` holds that id, and answers whether it added it. A
   * row already stored is left as it is, so the same write sent twice adds one row.
   */
  readonly createOne: (write: {
    readonly model: string
    readonly data: { readonly id: string } & Readonly<Record<string, unknown>>
  }) => Effect.Effect<boolean, BetterAuthError>
}

/** What one read of stored rows asks Better Auth's adapter: the model, and the fields its rows must hold. */
type RowQuery = RawFindManyQuery

/** The rows of one Better Auth model that a query names, read through the auth instance's own adapter. */
const storedRows: {
  (query: RowQuery): (self: GrantStore) => Effect.Effect<ReadonlyArray<unknown>, BetterAuthError>
  (self: GrantStore, query: RowQuery): Effect.Effect<ReadonlyArray<unknown>, BetterAuthError>
} = dual(
  2,
  Effect.fnUntraced(function* (
    self: GrantStore,
    query: RowQuery
  ): Effect.fn.Return<ReadonlyArray<unknown>, BetterAuthError> {
    const context = yield* Effect.tryPromise({
      try: () => self.$context,
      catch: BetterAuthError.fromOperationError("Handle")
    })
    return yield* Effect.tryPromise({
      try: () => context.adapter.findMany<unknown>(query),
      catch: BetterAuthError.fromOperationError("Handle")
    })
  })
)

const decodeHeader = O.liftThrowable(decodeProtectedHeader)

const isAccessToken = (token: string): boolean => O.exists(decodeHeader(token), (header) => header.typ === "at+jwt")

const bearerPattern = /^bearer +(\S+) *$/i

const bearerToken = (request: Request): O.Option<string> =>
  O.fromNullishOr(request.headers.get("authorization")).pipe(
    O.flatMap((header) => O.fromNullishOr(bearerPattern.exec(header))),
    O.flatMap((match) => O.fromNullishOr(match[1]))
  )

/**
 * Verifies one bearer access token against the auth instance's key set: signature, issuer, audience, expiry, the
 * `at+jwt` type and the required scope.
 *
 * @category programs
 */
export const verifyMcpAccessToken: {
  /**
   * Data-last: the check first, to ask it of an auth instance later.
   *
   * **Example** (Refusing a text that is not an access token)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { BetterAuthOptions } from "better-auth"
   * import { memoryAdapter } from "better-auth/adapters/memory"
   * import { betterAuth } from "better-auth/minimal"
   *
   * import { verifyMcpAccessToken } from "@beep/better-auth/BetterAuth"
   *
   * const options: BetterAuthOptions = {
   *   baseURL: "https://inventory.example",
   *   database: memoryAdapter({ jwks: [] }),
   *   secret: "an-example-secret-long-enough-for-better-auth"
   * }
   * const auth = betterAuth(options)
   * const check = verifyMcpAccessToken({
   *   token: "not-a-token",
   *   issuer: "https://inventory.example",
   *   audience: "https://inventory.example/mcp",
   *   scope: "items:read"
   * })
   * const verdict = await Effect.runPromise(check(auth))
   * verdict._tag
   * // => "Rejected"
   * ```
   */
  (check: BearerCheck): (self: GrantStore) => Effect.Effect<McpBearerVerdict, BetterAuthError>
  /**
   * Data-first: the auth instance and the check.
   *
   * **Example** (Refusing a token that is not one)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { BetterAuthOptions } from "better-auth"
   * import { memoryAdapter } from "better-auth/adapters/memory"
   * import { betterAuth } from "better-auth/minimal"
   *
   * import { verifyMcpAccessToken } from "@beep/better-auth/BetterAuth"
   *
   * const options: BetterAuthOptions = {
   *   baseURL: "https://inventory.example",
   *   database: memoryAdapter({ jwks: [] }),
   *   secret: "an-example-secret-long-enough-for-better-auth"
   * }
   * const auth = betterAuth(options)
   * const verdict = await Effect.runPromise(
   *   verifyMcpAccessToken(auth, {
   *     token: "not-a-token",
   *     issuer: "https://inventory.example",
   *     audience: "https://inventory.example/mcp",
   *     scope: "items:read"
   *   })
   * )
   * verdict._tag
   * // => "Rejected"
   * ```
   */
  (self: GrantStore, check: BearerCheck): Effect.Effect<McpBearerVerdict, BetterAuthError>
} = dual(
  2,
  Effect.fn("BetterAuth.verifyMcpAccessToken")(function* (
    self: GrantStore,
    check: BearerCheck
  ): Effect.fn.Return<McpBearerVerdict, BetterAuthError> {
    if (!isAccessToken(check.token)) return rejected(401)
    const rows = yield* storedRows(self, { model: "jwks" })
    const now = yield* DateTime.now
    const keys = A.filterMap(
      rows,
      Filter.fromPredicateOption((row: unknown) =>
        readStoredKey(row).pipe(
          O.filter((key) => O.match(key.expiresAt, { onNone: () => true, onSome: DateTime.isGreaterThan(now) })),
          O.map((key) => Struct.assign(key.publicKey, { kid: key.id }))
        )
      )
    )
    const verified = yield* Effect.tryPromise({
      try: () =>
        jwtVerify(check.token, createLocalJWKSet({ keys }), { issuer: check.issuer, audience: check.audience }),
      catch: () => "unverified"
    }).pipe(Effect.option)
    if (O.isNone(verified)) return rejected(401)
    const { scope } = verified.value.payload
    if (!P.isString(scope) || !A.contains(Str.split(" ")(scope), check.scope)) return rejected(403)
    return McpBearerVerdict.Verified({ claims: { ...verified.value.payload } })
  })
)

/**
 * Whether a consent row still ties this user, client and organization together.
 *
 * @category predicates
 */
export const oauthConsentStands: {
  /**
   * Data-last: the query first, to ask it of an auth instance later.
   *
   * **Example** (No consent is stored yet)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { BetterAuthOptions } from "better-auth"
   * import { memoryAdapter } from "better-auth/adapters/memory"
   * import { betterAuth } from "better-auth/minimal"
   *
   * import { oauthConsentStands } from "@beep/better-auth/BetterAuth"
   *
   * const options: BetterAuthOptions = {
   *   baseURL: "https://inventory.example",
   *   database: memoryAdapter({ oauthConsent: [] }),
   *   secret: "an-example-secret-long-enough-for-better-auth",
   *   // The OAuth provider plugin declares the consent table; this stand-in declares only that.
   *   plugins: [
   *     {
   *       id: "consents",
   *       schema: {
   *         oauthConsent: {
   *           fields: {
   *             userId: { type: "string" },
   *             clientId: { type: "string" },
   *             referenceId: { type: "string" }
   *           }
   *         }
   *       }
   *     }
   *   ]
   * }
   * const auth = betterAuth(options)
   * const stands = oauthConsentStands({ userId: "user_ana", clientId: "client_reader", referenceId: "org_a" })
   * await Effect.runPromise(stands(auth))
   * // => false
   * ```
   */
  (query: ConsentQuery): (self: GrantStore) => Effect.Effect<boolean, BetterAuthError>
  /**
   * Data-first: the auth instance and the query.
   *
   * **Example** (Asking for a consent that was never given)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   *
   * import type { BetterAuthOptions } from "better-auth"
   * import { memoryAdapter } from "better-auth/adapters/memory"
   * import { betterAuth } from "better-auth/minimal"
   *
   * import { oauthConsentStands } from "@beep/better-auth/BetterAuth"
   *
   * const options: BetterAuthOptions = {
   *   baseURL: "https://inventory.example",
   *   database: memoryAdapter({ oauthConsent: [] }),
   *   secret: "an-example-secret-long-enough-for-better-auth",
   *   // The OAuth provider plugin declares the consent table; this stand-in declares only that.
   *   plugins: [
   *     {
   *       id: "consents",
   *       schema: {
   *         oauthConsent: {
   *           fields: {
   *             userId: { type: "string" },
   *             clientId: { type: "string" },
   *             referenceId: { type: "string" }
   *           }
   *         }
   *       }
   *     }
   *   ]
   * }
   * const auth = betterAuth(options)
   * await Effect.runPromise(
   *   oauthConsentStands(auth, { userId: "user_ana", clientId: "client_reader", referenceId: "org_a" })
   * )
   * // => false
   * ```
   */
  (self: GrantStore, query: ConsentQuery): Effect.Effect<boolean, BetterAuthError>
} = dual(
  2,
  Effect.fn("BetterAuth.oauthConsentStands")(function* (
    self: GrantStore,
    query: ConsentQuery
  ): Effect.fn.Return<boolean, BetterAuthError> {
    const rows = yield* storedRows(self, {
      model: "oauthConsent",
      where: [
        { field: "userId", value: query.userId },
        { field: "clientId", value: query.clientId },
        { field: "referenceId", value: query.referenceId }
      ]
    })
    return A.isReadonlyArrayNonEmpty(rows)
  })
)

const memoryStatements: Statements = defaultStatements
const memoryAc = createAccessControl(memoryStatements)
const memoryRoles: R.ReadonlyRecord<string, (typeof defaultRoles)[keyof typeof defaultRoles]> = defaultRoles
const makeMemoryOrg = () =>
  organization({
    ac: memoryAc,
    roles: memoryRoles,
    teams: { enabled: true, allowRemovingAllTeams: true },
    dynamicAccessControl: { enabled: true }
  })
type CoreAuthApi = BetterAuthApi<LayerAuth["api"]>
type UpdateUserEndpoint = (input: {
  readonly body: {
    readonly name?: string | undefined
    readonly image?: string | null | undefined
  } & R.ReadonlyRecord<string, unknown>
  readonly headers: Headers
}) => Effect.Effect<unknown, BetterAuthApiError, RuntimeContext>
type CoreDriverApi = Omit<CoreAuthApi, "updateUser"> & {
  readonly updateUser: UpdateUserEndpoint
}
type OrganizationPluginApi = BetterAuthApi<InferAPI<ReturnType<typeof makeMemoryOrg>["endpoints"]>>
type CreateOrgRoleEndpoint = (input: {
  readonly body: {
    readonly organizationId?: string | undefined
    readonly role: string
    readonly permission: R.ReadonlyRecord<string, ReadonlyArray<string>>
    readonly additionalFields?: R.ReadonlyRecord<string, unknown> | undefined
  }
  readonly headers: Headers
}) => Effect.Effect<unknown, BetterAuthApiError, RuntimeContext>
type OrganizationDriverApi = Omit<OrganizationPluginApi, "createOrgRole"> & {
  readonly createOrgRole: CreateOrgRoleEndpoint
}
type ApiKeyPluginApi = BetterAuthApi<InferAPI<ReturnType<typeof apiKey>["endpoints"]>>

/**
 * Better Auth's server API passed through unchanged from `@alchemy.run/better-auth`, covering core endpoints
 * and the optional organization (teams, dynamic access control) and API-key plugin endpoints.
 *
 * @category models
 */
export type BetterAuthDriverApi = CoreDriverApi &
  Partial<Omit<OrganizationDriverApi, keyof CoreDriverApi>> &
  Partial<Omit<ApiKeyPluginApi, keyof CoreDriverApi>>

/**
 * The host options callback result for `BetterAuth.layer`: database and signing secret come from the Database Layer
 * and the driver's secret policy.
 *
 * @category models
 */
export type BetterAuthLayerOptions = Omit<BetterAuthProps, "migrate" | "secret">

const memorySecret = "a-memory-secret-long-enough-for-better-auth"

const withExecutionScope = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
  Effect.serviceOption(Scope.Scope).pipe(
    Effect.flatMap(O.match({ onNone: (): Effect.Effect<A, E, R> => Effect.scoped(effect), onSome: () => effect }))
  )

const isServerOnly = (routing: unknown): boolean =>
  P.hasProperty(routing, "metadata") &&
  P.hasProperty(routing.metadata, "SERVER_ONLY") &&
  routing.metadata.SERVER_ONLY === true

const routeOfEndpoint = (endpoint: LayerAuth["api"][keyof LayerAuth["api"]]): O.Option<TraceRoute> => {
  if (!P.hasProperty(endpoint, "path") || !AuthEndpoint.is(endpoint.path)) return O.none()
  const { options: routing } = endpoint
  if (isServerOnly(routing)) return O.none()
  const { method } = routing
  return O.map(RoutePath.decodeOption(endpoint.path), (path) => ({
    template: endpoint.path,
    methods: A.isArray(method) ? method : [method],
    trailingSlash: Str.endsWith("/")(endpoint.path),
    path,
    segments: Str.split("/")(path)
  }))
}

const readStartupInfo = Effect.fnUntraced(function* (
  raw: Pick<LayerAuth, "options" | "api">
): Effect.fn.Return<{ readonly endpoint: (request: Request) => AuthEndpoint; readonly throwOnApiError: boolean }> {
  const { basePath, skipTrailingSlashes } = yield* AuthDriverOptions.decodeEffect(raw.options).pipe(
    Effect.catchTag("SchemaError", () =>
      Effect.die(BetterAuthInvariant.make({ message: "The options given to Better Auth did not read back" }))
    )
  )
  const tracePrefix = parseUrl(raw.options.baseURL).pipe(
    O.flatMap(({ pathname }) => RoutePath.decodeOption(pathname)),
    O.filter(Str.isNonEmpty),
    O.match({ onNone: () => basePath, onSome: identity })
  )
  const routes = A.filterMap(R.values(raw.api), Filter.fromPredicateOption(routeOfEndpoint))
  return {
    endpoint: endpointTemplate(routes, tracePrefix, skipTrailingSlashes),
    throwOnApiError: raw.options.onAPIError?.throw === true
  }
})

/** Both Workers read the same signing keys and consent rows, even where no auth routes are mounted. */
const bearerOver = ({
  issuer,
  runAuth
}: {
  readonly issuer: string
  readonly runAuth: <A, E>(body: (raw: LayerAuth) => Effect.Effect<A, E>) => Effect.Effect<A, E>
}): NonNullable<BetterAuthShape["mcpBearer"]> => ({
  issuer,
  verify: dual(2, (request: Request, options: BearerAudience) =>
    O.match(bearerToken(request), {
      onNone: () => Effect.succeed(rejected(401)),
      onSome: (token) => runAuth((raw) => verifyMcpAccessToken(raw, { ...options, token }))
    })
  ),
  consentStands: (query) => runAuth((raw) => oauthConsentStands(raw, query))
})

interface SessionApi {
  readonly mcpBearer?: NonNullable<BetterAuthShape["mcpBearer"]>
  readonly session: BetterAuthShape["session"]
  readonly api: BetterAuthShape["api"]
  readonly adapter: BetterAuthShape["adapter"]
}

const readAdapterOver = (
  run: <A, E>(body: (raw: LayerAuth) => Effect.Effect<A, E>) => Effect.Effect<A, E>
): BetterAuthAdapter => {
  const withAdapter = <A>(
    use: (adapter: RawAdapter) => Effect.Effect<A, BetterAuthError>
  ): Effect.Effect<A, BetterAuthError> =>
    run((raw) =>
      Effect.tryPromise({
        try: () => raw.$context,
        catch: BetterAuthError.fromOperationError("Handle")
      }).pipe(Effect.flatMap((context) => use(context.adapter)))
    )
  return {
    findOne: (query) =>
      withAdapter((adapter) =>
        Effect.tryPromise({
          try: () =>
            adapter.findOne<unknown>({
              model: query.model,
              where: [...query.where],
              ...(P.isUndefined(query.select) ? {} : { select: [...query.select] }),
              ...(P.isUndefined(query.join) ? {} : { join: query.join })
            }),
          catch: BetterAuthError.fromOperationError("Handle")
        })
      ).pipe(Effect.map(O.fromNullishOr)),
    findMany: (query) =>
      withAdapter((adapter) =>
        Effect.tryPromise({
          try: () =>
            adapter.findMany<unknown>({
              model: query.model,
              ...(P.isUndefined(query.where) ? {} : { where: [...query.where] }),
              ...(P.isUndefined(query.limit) ? {} : { limit: query.limit }),
              ...(P.isUndefined(query.select) ? {} : { select: [...query.select] }),
              ...(P.isUndefined(query.sortBy) ? {} : { sortBy: query.sortBy }),
              ...(P.isUndefined(query.offset) ? {} : { offset: query.offset }),
              ...(P.isUndefined(query.join) ? {} : { join: query.join })
            }),
          catch: BetterAuthError.fromOperationError("Handle")
        })
      ),
    count: (query) =>
      withAdapter((adapter) =>
        Effect.tryPromise({
          try: () =>
            adapter.count({
              model: query.model,
              ...(P.isUndefined(query.where) ? {} : { where: [...query.where] })
            }),
          catch: BetterAuthError.fromOperationError("Handle")
        })
      ),
    createOne: (write) =>
      withAdapter((adapter) =>
        Effect.tryPromise({
          try: () => adapter.findOne<unknown>({ model: write.model, where: [{ field: "id", value: write.data.id }] }),
          catch: BetterAuthError.fromOperationError("Handle")
        }).pipe(
          Effect.flatMap((stored) =>
            P.isNotNull(stored)
              ? Effect.succeed(false)
              : Effect.tryPromise({
                  // The id is the caller's: Better Auth makes its own unless told to keep the one given.
                  try: () =>
                    adapter.create<Record<string, unknown>>({
                      model: write.model,
                      data: { ...write.data },
                      forceAllowId: true
                    }),
                  catch: BetterAuthError.fromOperationError("Handle")
                }).pipe(Effect.as(true))
          )
        )
      )
  }
}

const unmountedHandle = Effect.fn("BetterAuth.handle")(function* (): Effect.fn.Return<Response> {
  return yield* Effect.succeed(new Response(null, { status: 404 }))
})

const unknownEndpoint: BetterAuthShape["endpoint"] = () => "unknown"

const tracedSession = (
  read: (headers: Headers) => Effect.Effect<unknown, BetterAuthError>
): BetterAuthShape["session"] =>
  Effect.fn("BetterAuth.session")(function* (
    headers: Headers
  ): Effect.fn.Return<O.Option<AuthSession>, BetterAuthError> {
    const answer = yield* read(headers)
    const found = yield* authSessionOf(answer).pipe(BetterAuthError.mapError("Session"))
    yield* Span.note({ "auth.signed_in": O.isSome(found) })
    return found
  }, Span.outcome())

const unmountedSessionLayer = <R>(
  build: Effect.Effect<SessionApi, never, R>
): Layer.Layer<BetterAuth, never, Exclude<R, Scope.Scope>> =>
  Layer.effect(
    BetterAuth,
    Effect.gen(function* () {
      const built = yield* build
      const publicOrigin: BetterAuthShape["publicOrigin"] = O.none()
      const handle: BetterAuthShape["handle"] = unmountedHandle
      const endpoint: BetterAuthShape["endpoint"] = unknownEndpoint
      const session: BetterAuthShape["session"] = built.session
      const api: BetterAuthShape["api"] = built.api
      const adapter: BetterAuthShape["adapter"] = built.adapter
      return BetterAuth.of({
        publicOrigin,
        handle,
        endpoint,
        session,
        api,
        adapter,
        ...O.match(O.fromUndefinedOr(built.mcpBearer), {
          onNone: () => ({}),
          onSome: (mcpBearer) => ({ mcpBearer })
        })
      })
    })
  )

const memoryBundle: Effect.Effect<{
  readonly api: BetterAuthDriverApi
  readonly adapter: BetterAuthAdapter
}> = Effect.gen(function* () {
  const props: BetterAuthProps = {
    secret: memorySecret,
    logger: { disabled: true },
    rateLimit: { enabled: false },
    emailAndPassword: { enabled: true },
    plugins: [makeMemoryOrg(), apiKey()]
  }
  const database = yield* Layer.build(Memory())
  const instance = yield* AlchemyBetterAuth<BetterAuthProps>({ ...props, migrate: false }).pipe(
    Effect.provideContext(database)
  )
  const runMemory = <A, E>(body: (raw: LayerAuth) => Effect.Effect<A, E>): Effect.Effect<A, E> =>
    Layer.build(RuntimeContext.phantom).pipe(
      Effect.scoped,
      Effect.flatMap((runtime) => instance.auth.pipe(Effect.provideContext(runtime), Effect.flatMap(body))),
      withExecutionScope
    )
  return {
    api: instance.api,
    adapter: readAdapterOver(runMemory)
  }
}).pipe(Effect.scoped)

/**
 * Better Auth for one isolate: its HTTP handler, the session lookup, its effectified server `api`, its database
 * adapter's reads and one bounded add, and the MCP bearer check when the site mounts it.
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
  /** Every server endpoint of Better Auth passed through from `@alchemy.run/better-auth`. */
  readonly api: BetterAuthDriverApi
  /** Better Auth's configured database adapter inside the driver's execution boundary: its reads and one bounded add. */
  readonly adapter: BetterAuthAdapter
  /**
   * The origin of the address people open the app at, when one is configured. Behind a proxy the Worker sees its
   * own address, not that one, so a cross-site check is told it.
   */
  readonly publicOrigin: O.Option<string>
  /**
   * Verifies an MCP access token and reads whether its consent row is still stored. Present on the site's auth
   * instance. Absent on a test double that only reads sessions.
   */
  readonly mcpBearer?: {
    /** The origin that signs MCP tokens: the public origin, or the loopback issuer without one. */
    readonly issuer: string
    readonly verify: {
      (options: BearerAudience): (request: Request) => Effect.Effect<McpBearerVerdict, BetterAuthError>
      (request: Request, options: BearerAudience): Effect.Effect<McpBearerVerdict, BetterAuthError>
    }
    readonly consentStands: (query: ConsentQuery) => Effect.Effect<boolean, BetterAuthError>
  }
}

/**
 * Better Auth for one isolate: its HTTP handler, session lookup and server `api`.
 *
 * @category services
 */
export class BetterAuth extends Context.Service<BetterAuth, BetterAuthShape>()($I.id("BetterAuth")) {
  /**
   * The public origin, MCP token issuer and cookie security flag derived from `settings`.
   */
  static readonly publicSettings = (settings: BetterAuthSettings): Omit<ResolvedAuth, "secret"> => {
    const baseURL = O.map(settings.publicUrl, (url) => url.origin)
    return {
      baseURL,
      // Settled once, where the settings enter: every MCP token is signed and checked against this origin.
      issuer: O.match(settings.publicUrl, { onNone: () => loopbackIssuer, onSome: (url) => url.origin }),
      secureCookies: O.match(settings.publicUrl, {
        onNone: () => settings.production,
        onSome: (url) => url.protocol === "https:"
      })
    }
  }

  /**
   * Better Auth's server API backed by Alchemy's in-memory Database, with the organization (teams, dynamic access
   * control) and API-key plugins enabled. Used by `sessionsOnly` and test stand-ins.
   */
  static readonly memoryApi: Effect.Effect<BetterAuthDriverApi> = memoryBundle.pipe(Effect.map(({ api }) => api))

  /**
   * A Better Auth that only reads sessions, with `lookup`: it mounts no route, so every /api/auth request answers 404,
   * names no endpoint, has no public origin, and provides `api` and `adapter` over Alchemy's `Memory` Database.
   *
   * **When to use**
   *
   * A test stand-in for sign-in that does not configure its own database layer.
   */
  static readonly sessionsOnly = (lookup: BetterAuthShape["session"]): Layer.Layer<BetterAuth> =>
    memoryBundle.pipe(
      Effect.map(({ api, adapter }) => ({ session: lookup, api, adapter })),
      unmountedSessionLayer
    )

  /**
   * A session-reading Better Auth built on `@alchemy.run/better-auth` with `migrate: false` and no startup probe:
   * `handle` answers 404, `session` decodes via `authSessionOf` under a `BetterAuth.session` span, and `api` and
   * `adapter` run against the provided Database Layer.
   */
  static readonly sessionsFrom = ({
    mcpIssuer,
    ...props
  }: Omit<BetterAuthProps, "migrate"> & { readonly mcpIssuer?: string }): Layer.Layer<
    BetterAuth,
    never,
    AuthDatabase
  > =>
    unmountedSessionLayer(
      Effect.gen(function* () {
        const authDatabase = yield* AuthDatabase
        const context = yield* Effect.context<RuntimeContext>()
        const runtime = Context.pick(RuntimeContext)(context)
        const hookRuntime = makeHookRuntime(context)
        const alchemy = yield* AlchemyBetterAuth<BetterAuthProps>({ ...props, migrate: false })
        const enterBoundary = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> =>
          Effect.context<never>().pipe(
            Effect.flatMap((requestContext) =>
              withHookBoundaryEffect({
                boundary: makeHookBoundary({ runtime: hookRuntime, database: authDatabase, requestContext }),
                effect
              })
            )
          )
        const runAuth = <A, E>(body: (raw: LayerAuth) => Effect.Effect<A, E>): Effect.Effect<A, E> =>
          alchemy.auth.pipe(Effect.provideContext(runtime), Effect.flatMap(body), enterBoundary, withExecutionScope)
        return {
          ...O.match(O.fromUndefinedOr(mcpIssuer), {
            onNone: () => ({}),
            onSome: (issuer) => ({ mcpBearer: bearerOver({ issuer, runAuth }) })
          }),
          session: tracedSession((headers) =>
            alchemy
              .getSession(headers)
              .pipe(
                BetterAuthError.mapError("Session"),
                Effect.provideContext(runtime),
                enterBoundary,
                withExecutionScope
              )
          ),
          api: P.isObjectKeyword(alchemy.api)
            ? wrapApiWithHookBoundary({
                api: alchemy.api,
                enter: (effect) => effect.pipe(enterBoundary, withExecutionScope)
              })
            : alchemy.api,
          adapter: readAdapterOver(runAuth)
        }
      })
    ).pipe(Layer.provide(RuntimeContext.phantom))

  /**
   * Better Auth from the settings and the host's options, built on `@alchemy.run/better-auth`'s `BetterAuth` over
   * the provided `Database` Layer (`migrate: false`) with `api` passed through unchanged. In production a missing or
   * short secret fails with `BetterAuthConfigError`; in development a random one is made and a warning logged. A setup
   * Better Auth cannot start (its database adapter or a plugin throws) fails with `BetterAuthError`, operation `Start`.
   */
  static readonly layer: {
    /**
     * Data-first. Supply the host settings and options callback together.
     *
     * **Example** (Build a layer with per-request origins)
     *
     * ```ts
     * import * as Layer from "effect/Layer"
     * import * as O from "effect/Option"
     *
     * import { BetterAuth } from "@beep/better-auth/BetterAuth"
     * import { BetterAuthSettings } from "@beep/better-auth/BetterAuthConfig"
     *
     * const settings = BetterAuthSettings.make({ production: false })
     * const layer = BetterAuth.layer(settings, ({ baseURL }) => ({
     *   baseURL: O.getOrUndefined(baseURL)
     * }))
     * Layer.isLayer(layer)
     * // => true
     * ```
     */
    (
      settings: BetterAuthSettings,
      options: (resolved: ResolvedAuth) => BetterAuthLayerOptions
    ): Layer.Layer<BetterAuth, BetterAuthConfigError | BetterAuthError, AuthDatabase>
    /**
     * Data-last. Bind the options callback before choosing the host settings.
     *
     * **Example** (Reuse the host options across deployments)
     *
     * ```ts
     * import * as Layer from "effect/Layer"
     *
     * import { BetterAuth } from "@beep/better-auth/BetterAuth"
     * import { BetterAuthSettings } from "@beep/better-auth/BetterAuthConfig"
     *
     * const forSettings = BetterAuth.layer(({ secureCookies }) => ({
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
      options: (resolved: ResolvedAuth) => BetterAuthLayerOptions
    ): (settings: BetterAuthSettings) => Layer.Layer<BetterAuth, BetterAuthConfigError | BetterAuthError, AuthDatabase>
  } = dual(
    2,
    (
      settings: BetterAuthSettings,
      options: (resolved: ResolvedAuth) => BetterAuthLayerOptions
    ): Layer.Layer<BetterAuth, BetterAuthConfigError | BetterAuthError, AuthDatabase> =>
      Layer.effect(
        BetterAuth,
        Effect.gen(function* () {
          const choice = yield* Effect.fromResult(resolveAuthSecret(settings))
          const secret = yield* AuthSecret.match(choice, {
            Configured: ({ secret }) => Effect.succeed(secret),
            Ephemeral: ephemeralSecret
          })
          const authDatabase = yield* AuthDatabase
          const requestRuntime = yield* makeExecutionMemo(authDatabase.runtime)
          const memoizedDatabase: DatabaseService = { ...authDatabase, runtime: requestRuntime }
          const context = yield* Effect.context<RuntimeContext>()
          const runtime = Context.pick(RuntimeContext)(context)
          const hookRuntime = makeHookRuntime(context)
          const resolved = BetterAuth.publicSettings(settings)
          const publicOrigin: BetterAuthShape["publicOrigin"] = resolved.baseURL
          const issuer = resolved.issuer
          const built = options({ secret, ...resolved })
          const props: BetterAuthProps = { ...built, migrate: false, secret }
          const alchemy = yield* AlchemyBetterAuth<BetterAuthProps>(props).pipe(
            Effect.provideService(AuthDatabase, memoizedDatabase)
          )
          const boundaryDatabase = (resolvedDatabase: DatabaseInput): DatabaseService => ({
            provider: authDatabase.provider,
            runtime: Effect.succeed(resolvedDatabase)
          })
          const inRequestBoundary = <A, E, R>(
            run: (raw: LayerAuth) => Effect.Effect<A, E, R>
          ): Effect.Effect<A, E, R> =>
            Effect.context<never>().pipe(
              Effect.flatMap((requestContext) =>
                requestRuntime.pipe(
                  Effect.provideContext(runtime),
                  Effect.flatMap((resolvedDatabase) =>
                    alchemy.auth.pipe(
                      Effect.provideContext(runtime),
                      Effect.flatMap((raw) =>
                        withHookBoundaryEffect({
                          boundary: makeHookBoundary({
                            runtime: hookRuntime,
                            database: boundaryDatabase(resolvedDatabase),
                            requestContext
                          }),
                          effect: run(raw)
                        })
                      )
                    )
                  )
                )
              ),
              withExecutionScope
            )
          const runAuth = inRequestBoundary

          // Better Auth starts its database adapter and plugins when it is made, in a Promise it awaits only on the
          // first request. A setup that cannot start fails here, so the Worker does not report itself ready.
          const startup = yield* requestRuntime.pipe(
            Effect.provideContext(runtime),
            Effect.zipWith(alchemy.auth.pipe(Effect.provideContext(runtime)), (resolvedDatabase, raw) => ({
              resolvedDatabase,
              raw
            })),
            Effect.catchDefect((cause) => Effect.fail(BetterAuthError.make({ operation: "Start", cause }))),
            Effect.flatMap(({ resolvedDatabase, raw }) =>
              withHookBoundaryEffect({
                boundary: makeHookBoundary({
                  runtime: hookRuntime,
                  database: boundaryDatabase(resolvedDatabase),
                  requestContext: context
                }),
                effect: Effect.tryPromise({
                  try: () => raw.$context,
                  catch: BetterAuthError.fromOperationError("Start")
                }).pipe(Effect.andThen(readStartupInfo(raw)))
              })
            ),
            Effect.scoped
          )
          const endpoint: BetterAuthShape["endpoint"] = startup.endpoint
          const throwOnApiError = startup.throwOnApiError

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
            const response = yield* runAuth((raw) =>
              Effect.tryPromise({
                try: () => raw.handler(request),
                catch: BetterAuthError.fromOperationError("Handle")
              })
            ).pipe(
              Effect.catchTag("BetterAuthError", (failure) =>
                throwOnApiError
                  ? Effect.as(handlerFailure, new Response(null, { status: 500, statusText: "Internal Server Error" }))
                  : Effect.fail(failure)
              )
            )
            if (O.isNone(mounted)) {
              yield* answeredWrite({ method: request.method, endpoint: template, status: response.status })
            }
            return response
          }, handleOutcome)
          const session: BetterAuthShape["session"] = tracedSession((headers) =>
            runAuth((raw) =>
              Effect.tryPromise({
                try: () => raw.api.getSession({ headers }),
                catch: BetterAuthError.fromOperationError("Session")
              })
            )
          )
          const mcpBearer: BetterAuthShape["mcpBearer"] = bearerOver({ issuer, runAuth })
          const api: BetterAuthShape["api"] = wrapApiWithHookBoundary({
            api: alchemy.api,
            enter: (effect) => inRequestBoundary(() => effect)
          })
          const adapter: BetterAuthShape["adapter"] = readAdapterOver(runAuth)
          return BetterAuth.of({ publicOrigin, handle, endpoint, session, api, adapter, mcpBearer })
        }).pipe(Effect.withSpan("BetterAuth.layer"))
      ).pipe(Layer.provide(Layer.merge(SecureRandom.layerWebCrypto, RuntimeContext.phantom)))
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

  /**
   * Runs an endpoint effect returned by `BetterAuth.api` inside the driver's execution scope and runtime context,
   * keeping Alchemy's `RuntimeContext` inside the driver seam.
   */
  static readonly runApi = <A, E>(effect: Effect.Effect<A, E, RuntimeContext>): Effect.Effect<A, E> =>
    Layer.build(RuntimeContext.phantom).pipe(
      Effect.scoped,
      Effect.flatMap((runtime) => effect.pipe(Effect.provideContext(runtime))),
      withExecutionScope
    )
}
