/**
 * Decide authorization before applying rate limits. The caller accounts only for released requests.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { GraphQLSchema } from "graphql"

import { JsonValue } from "@beep/schema/Wire"

import { judgeGraphql } from "./Graphql.rules.ts"
import { Decision, judgeRule, pass, refuse } from "./Guard.rules.ts"
import type { GuardRequest } from "./Guard.schema.ts"
import type { RecordList } from "./Target.schema.ts"
import { CallEffect, Target } from "./Target.schema.ts"

const readJson = (body: string): unknown => {
  const decoded = JsonValue.FromJson.decodeOption(body)
  return O.isSome(decoded) ? decoded.value : undefined
}

// The media type of a form-encoded body, which an HTTP rule reads into the same arguments as a JSON object.
const formType = "application/x-www-form-urlencoded"

// Each key once, every value a string; a key sent twice gives no arguments, so the request is refused.
const readPairs = (params: URLSearchParams): Readonly<Record<string, string>> | undefined => {
  const pairs = A.fromIterable(params)
  const keys = A.map(pairs, ([key]) => key)
  return A.dedupe(keys).length === keys.length ? R.fromEntries(pairs) : undefined
}

// A body as the arguments a rule judges: none is an empty object, JSON and a form are read, anything else is invalid.
const readBody = ({ type, body }: { readonly type: string; readonly body: string | undefined }): unknown => {
  if (body === undefined) return {}
  if (type === formType) return readPairs(new URLSearchParams(body))
  return readJson(body)
}

const envelopeFromUrl = (url: URL): unknown => {
  const args: Record<string, unknown> = {}
  for (const [key, value] of url.searchParams) {
    if (!A.contains(["query", "variables", "operationName", "extensions"], key) || R.has(args, key)) return undefined
    args[key] = key === "variables" || key === "extensions" ? readJson(value) : value
    if (args[key] === undefined) return undefined
  }
  return args
}

const unsafeParameter = ({
  params,
  key,
  value
}: {
  readonly params: Record<string, string>
  readonly key: string
  readonly value: string
}) =>
  !/^[A-Za-z0-9_-]+$/.test(value) || R.has(params, key) || A.contains(["__proto__", "constructor", "prototype"], key)

// Match one template segment, binding it into params when it is a parameter; false when it does not match.
const bindSegment = ({
  params,
  segment,
  value
}: {
  readonly params: Record<string, string>
  readonly segment: string
  readonly value: string
}): boolean => {
  if (!/^:[a-zA-Z_]\w*$/.test(segment)) return segment === value
  const key = Str.slice(segment, 1)
  if (unsafeParameter({ params, key, value })) return false
  params[key] = value
  return true
}

const bindings = ({ template, path }: { readonly template: string; readonly path: string }) => {
  const segments = Str.split(template, "/")
  const values = Str.split(path, "/")
  if (segments.length !== values.length) return undefined
  const params: Record<string, string> = {}
  for (const [i, segment] of segments.entries()) {
    const value = values[i]
    if (value === undefined || !bindSegment({ params, segment, value })) return undefined
  }
  return params
}

interface RequestContext {
  readonly target: Target
  readonly records: RecordList
  readonly req: GuardRequest
  readonly url: URL
  readonly schema?: GraphQLSchema | undefined
  readonly allowRecordWrite?: boolean | undefined
}

const allowedTransport = ({ req, url }: RequestContext): boolean => {
  const socket = A.contains(["ws:", "wss:"], url.protocol)
  if (req.socket !== socket) return false
  if (A.contains(["https:", "wss:"], url.protocol)) return true
  return A.contains(["http:", "ws:"], url.protocol) && A.contains(["localhost", "127.0.0.1", "[::1]"], url.hostname)
}

const reachable = (ctx: RequestContext): boolean =>
  allowedTransport(ctx) &&
  Str.isEmpty(ctx.url.username) &&
  Str.isEmpty(ctx.url.password) &&
  !/(?:^|[.-])(?:staging|support)(?:[.-]|$)/i.test(ctx.url.hostname)

const allowedOrigin = (ctx: RequestContext): boolean => reachable(ctx) && A.contains(ctx.target.hosts, ctx.url.host)

/**
 * Whether a request reaches one of the target's sign-in hosts while the person is still signing in. Such a request
 * passes only as a read (`GET`, `HEAD` or `OPTIONS` with no body) or under one of the target's `SignIn` rules; every
 * other method is held, listed or not. Once the landing check succeeds the host keeps only what its other entries
 * allow.
 *
 * @category predicates
 */
export const signingInAt: {
  /**
   * Data-last: the request and its URL first, for a pipe over targets.
   *
   * **Example** (Checking a sign-in step in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { signingInAt } from "./RequestGuard.rules.ts"
   *
   * const capture = {
   *   session: {
   *     startUrl: "https://app.test/",
   *     landingUrl: "https://app.test/home",
   *     signedInSelector: "main",
   *     landingSurface: "Home",
   *     signInHosts: ["auth.test"]
   *   },
   *   denyRoutes: [],
   *   denyDialogs: [],
   *   maskFields: []
   * }
   * pipe({ capture }, signingInAt({ signingIn: true }, new URL("https://auth.test/login")))
   * // => true
   * ```
   */
  (req: Pick<GuardRequest, "signingIn">, url: URL): (target: Pick<Target, "capture">) => boolean
  /**
   * Data-first: the target, the request and its URL.
   *
   * **Example** (Refusing the sign-in allowance after landing)
   *
   * ```ts
   * import { signingInAt } from "./RequestGuard.rules.ts"
   *
   * const capture = {
   *   session: {
   *     startUrl: "https://app.test/",
   *     landingUrl: "https://app.test/home",
   *     signedInSelector: "main",
   *     landingSurface: "Home",
   *     signInHosts: ["auth.test"]
   *   },
   *   denyRoutes: [],
   *   denyDialogs: [],
   *   maskFields: []
   * }
   * signingInAt({ capture }, { signingIn: false }, new URL("https://auth.test/login"))
   * // => false
   * ```
   */
  (target: Pick<Target, "capture">, req: Pick<GuardRequest, "signingIn">, url: URL): boolean
} = dual(
  3,
  (target: Pick<Target, "capture">, req: Pick<GuardRequest, "signingIn">, url: URL): boolean =>
    req.signingIn === true && A.contains(target.capture.session?.signInHosts ?? [], url.host)
)

/**
 * Whether a request reaches one of the target's identity hosts while the person is still signing in. An identity host
 * is an outside provider's (the person's own account elsewhere), never one of the target's: such a request passes with
 * any method and header, unrecorded, and after the landing check the host is refused like any other.
 *
 * @category predicates
 */
export const identityHostAt: {
  /**
   * Data-last: the request and its URL first, for a pipe over targets.
   *
   * **Example** (Checking an identity provider's page in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { identityHostAt } from "./RequestGuard.rules.ts"
   *
   * const capture = {
   *   session: {
   *     startUrl: "https://app.test/",
   *     landingUrl: "https://app.test/home",
   *     signedInSelector: "main",
   *     landingSurface: "Home",
   *     identityHosts: ["accounts.idp.test"]
   *   },
   *   denyRoutes: [],
   *   denyDialogs: [],
   *   maskFields: []
   * }
   * pipe({ capture }, identityHostAt({ signingIn: true }, new URL("https://accounts.idp.test/signin")))
   * // => true
   * ```
   */
  (req: Pick<GuardRequest, "signingIn">, url: URL): (target: Pick<Target, "capture">) => boolean
  /**
   * Data-first: the target, the request and its URL.
   *
   * **Example** (Refusing an identity host after landing)
   *
   * ```ts
   * import { identityHostAt } from "./RequestGuard.rules.ts"
   *
   * const capture = {
   *   session: {
   *     startUrl: "https://app.test/",
   *     landingUrl: "https://app.test/home",
   *     signedInSelector: "main",
   *     landingSurface: "Home",
   *     identityHosts: ["accounts.idp.test"]
   *   },
   *   denyRoutes: [],
   *   denyDialogs: [],
   *   maskFields: []
   * }
   * identityHostAt({ capture }, { signingIn: false }, new URL("https://accounts.idp.test/signin"))
   * // => false
   * ```
   */
  (target: Pick<Target, "capture">, req: Pick<GuardRequest, "signingIn">, url: URL): boolean
} = dual(
  3,
  (target: Pick<Target, "capture">, req: Pick<GuardRequest, "signingIn">, url: URL): boolean =>
    req.signingIn === true && A.contains(target.capture.session?.identityHosts ?? [], url.host)
)

const deniedPath = ({ target, url }: RequestContext): boolean =>
  /[%;\\]|\/\/|\.map(?:$|\/)/i.test(url.pathname) ||
  A.some(
    target.denyPaths,
    (p) => p === "/" || url.pathname === p || Str.startsWith(url.pathname, Str.endsWith(p, "/") ? p : p + "/")
  )

const socketPayload = (req: GuardRequest): unknown => {
  const frame = readJson(req.body ?? "")
  return P.isObject(frame) && A.contains(["subscribe", "start"], String(frame.type)) ? frame.payload : undefined
}

const postEnvelope = ({ type, body }: { readonly type: string; readonly body: string | undefined }): unknown => {
  if (body === undefined) return undefined
  if (type === "application/json") return readJson(body)
  if (type === "application/graphql") return { query: body }
  return undefined
}

const graphqlEnvelope = ({ ctx, type }: { readonly ctx: RequestContext; readonly type: string }): unknown => {
  const { req, url } = ctx
  if (req.socket) return socketPayload(req)
  if (req.method === "GET" && req.body === undefined) return envelopeFromUrl(url)
  if (req.method !== "POST" || Str.isNonEmpty(url.search)) return undefined
  return postEnvelope({ type, body: req.body })
}

const ambiguousEndpoint = ({ target, url }: RequestContext): boolean =>
  A.some(
    target.graphqlPaths,
    (path) => Str.toLowerCase(path) === Str.toLowerCase(Str.replace(url.pathname, /\/+$/, ""))
  ) || A.some(["query", "operationName", "variables", "extensions"], (key) => url.searchParams.has(key))

/** Identify one REST rule and the path parameters it binds.
 * @category getters
 */
export const matchHttpRule = ({
  target,
  method,
  host,
  pathname
}: {
  readonly target: Target
  readonly method: string
  readonly host: string
  readonly pathname: string
}) => {
  const matches = A.flatMap(target.rules, (rule) => {
    if (
      !Target.address.guards.Http(rule.address) ||
      rule.address.method !== method ||
      (rule.address.host ?? target.apiHost) !== host
    )
      return []
    const route = bindings({ template: rule.address.route, path: pathname })
    return route === undefined ? [] : [{ rule, route }]
  })
  return matches.length === 1 ? matches[0] : undefined
}

/**
 * The media type of a stream of JSON lines, which a call rule may carry when it names the route
 *
 * @category constants
 */
export const ndjsonType = "application/x-ndjson"

// One JSON object a rule judges: the whole body, or one line of a stream of JSON lines.
const judgeBody = ({
  ctx,
  match,
  body
}: {
  readonly ctx: RequestContext
  readonly match: Match
  readonly body: unknown
}): Decision => {
  // Each key of the query is a `query.<key>` argument, passed only where the rule lists it.
  const query = readPairs(ctx.url.searchParams)
  if (query === undefined) return refuse("Invalid HTTP query")
  return P.isObject(body) && !A.isArray(body)
    ? judgeRule({
        target: ctx.target,
        records: ctx.records,
        rule: match.rule,
        args: { body, route: match.route, query },
        schemaIds: [],
        allowRecordWrite: ctx.allowRecordWrite,
        writesHeld: ctx.req.writesHeld,
        signingIn: ctx.req.signingIn
      })
    : refuse("Invalid HTTP body")
}

type Match = NonNullable<ReturnType<typeof matchHttpRule>>

// A stream of JSON lines passes only under a call rule that names its route, and only when every line passes it.
const ndjsonWrite = ({ ctx, match }: { readonly ctx: RequestContext; readonly match: Match }): Decision => {
  if (!Target.action.guards.Call(match.rule.action)) return refuse("Unsupported HTTP write")
  const lines = A.filter(Str.split(ctx.req.body ?? "", "\n"), Str.isNonEmpty)
  if (!A.isReadonlyArrayNonEmpty(lines)) return refuse("Invalid HTTP body")
  return A.reduce(lines, pass, (decision: Decision, line) =>
    Decision.guards.Pass(decision) ? judgeBody({ ctx, match, body: readJson(line) }) : decision
  )
}

const httpWrite = ({ ctx, type }: { readonly ctx: RequestContext; readonly type: string }): Decision => {
  const { target, req, url } = ctx
  const match = matchHttpRule({ target, method: req.method, host: url.host, pathname: url.pathname })
  if (match === undefined) return refuse("Unlisted HTTP request")
  if (type === ndjsonType) return ndjsonWrite({ ctx, match })
  return judgeBody({ ctx, match, body: readBody({ type, body: req.body }) })
}

// Writes reach the API host, or another host only where a rule names it, as JSON, a form or a stream of JSON lines.
const supportedWrite = ({ ctx, type }: { readonly ctx: RequestContext; readonly type: string }) =>
  (ctx.url.host === ctx.target.apiHost ||
    A.some(ctx.target.rules, ({ address }) => Target.address.guards.Http(address) && address.host === ctx.url.host)) &&
  (ctx.req.body === undefined || A.contains(["application/json", formType, ndjsonType], type))

const judgeHttp = ({ ctx, type }: { readonly ctx: RequestContext; readonly type: string }): Decision => {
  const { req } = ctx
  if (ambiguousEndpoint(ctx) || req.socket) return refuse("Unrecognized endpoint")
  if (A.contains(["GET", "HEAD", "OPTIONS"], req.method) && req.body === undefined) return pass
  if (!supportedWrite({ ctx, type })) return refuse("Unsupported HTTP write")
  return httpWrite({ ctx, type })
}

const requestMediaType = ({ req, url }: RequestContext): string | undefined => {
  const headers = R.fromEntries(A.map(R.toEntries(req.headers), ([k, v]) => [Str.toLowerCase(k), v] as const))
  const override = A.some(R.keys(headers), (name) =>
    /(?:method-override|http-method|original-url|rewrite-url)/.test(name)
  )
  if (override || url.searchParams.has("_method")) return undefined
  return Str.toLowerCase(Str.trim(Str.split(headers["content-type"] ?? "", ";")[0]))
}

const graphqlPath = ({ target, url }: RequestContext): boolean =>
  url.host === target.apiHost && A.contains(target.graphqlPaths, url.pathname)

const judgeEndpoint = (ctx: RequestContext): Decision => {
  const { req, target, schema, records, allowRecordWrite } = ctx
  const type = requestMediaType(ctx)
  if (type === undefined) return refuse("Request override")
  if (!graphqlPath(ctx)) return judgeHttp({ ctx, type })
  if (schema === undefined) return refuse("GraphQL schema unavailable")
  return judgeGraphql({
    ctx: {
      target,
      records,
      schema,
      method: req.method,
      socket: req.socket,
      allowRecordWrite,
      writesHeld: req.writesHeld,
      signingIn: req.signingIn
    },
    envelope: graphqlEnvelope({ ctx, type })
  })
}

/**
 * The guard's reason for a request to a host the target does not list
 *
 * @category constants
 */
export const offTargetReason = "Origin is outside the target"

/**
 * The guard's reason for a request to a sign-in host, while the person signs in, that is neither a read nor one of
 * the target's sign-in calls
 *
 * @category constants
 */
export const signInHostHeld =
  "A sign-in host is sent reads and the target's sign-in calls only while the person signs in; this request is held"

const signInCall = (rule: Target["rules"][number]): boolean =>
  Target.action.guards.Call(rule.action) && CallEffect.is.SignIn(rule.action.effect)

// While the person signs in, a sign-in host gets reads and the target's `SignIn` rules, and nothing else: an unlisted
// call, a listed `Write` or `Read` call, and a socket are held.
const judgeSignInHost = (ctx: RequestContext): Decision =>
  O.getOrElse(signInHostAtOnce(ctx), () => {
    const type = requestMediaType(ctx)
    if (type === undefined) return refuse("Request override")
    const match = signInCallOf({ ctx, type })
    if (match === undefined) return refuse(signInHostHeld)
    return judgeBody({ ctx, match, body: readBody({ type, body: ctx.req.body }) })
  })

// What a sign-in host's request is before its type is read: refused off the target or as a socket, passed as a read
// with no body.
const signInHostAtOnce = (ctx: RequestContext): O.Option<Decision> => {
  const { req } = ctx
  if (!reachable(ctx)) return O.some(refuse(offTargetReason))
  if (req.socket) return O.some(refuse(signInHostHeld))
  return A.contains(["GET", "HEAD", "OPTIONS"], req.method) && req.body === undefined ? O.some(pass) : O.none()
}

// The target's sign-in rule a request matches, sent as JSON or a form; none for any other request. Its query and body
// are judged by the rule's fields.
const signInCallOf = (input: {
  readonly ctx: RequestContext
  readonly type: string
}): ReturnType<typeof matchHttpRule> => {
  const { req, target, url } = input.ctx
  const match = matchHttpRule({ target, method: req.method, host: url.host, pathname: url.pathname })
  const sentAsCall = req.body === undefined || A.contains(["application/json", formType], input.type)
  return match !== undefined && sentAsCall && signInCall(match.rule) ? match : undefined
}

// While the person signs in, an identity host is sent anything a browser can send there but a socket.
const judgeIdentityHost = (ctx: RequestContext): Decision =>
  reachable(ctx) && !ctx.req.socket ? pass : refuse(offTargetReason)

const decide = (ctx: RequestContext): Decision => {
  if (identityHostAt(ctx.target, ctx.req, ctx.url)) return judgeIdentityHost(ctx)
  if (signingInAt(ctx.target, ctx.req, ctx.url)) return judgeSignInHost(ctx)
  if (!allowedOrigin(ctx)) return refuse(offTargetReason)
  if (deniedPath(ctx)) return refuse("Denied path")
  return judgeEndpoint(ctx)
}

/**
 * Whether a request spends the target's API budget: it reaches the API host and, when the target names API paths,
 * one of those path prefixes.
 *
 * @category predicates
 */
export const countsAgainstBudget: {
  /**
   * Data-last: the URL first, for a pipe over targets.
   *
   * **Example** (Counting an API path in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { countsAgainstBudget } from "./RequestGuard.rules.ts"
   *
   * pipe({ apiHost: "app.test", apiPaths: ["/api/"] }, countsAgainstBudget(new URL("https://app.test/api/items")))
   * // => true
   * ```
   */
  (url: URL): (target: Pick<Target, "apiHost" | "apiPaths">) => boolean
  /**
   * Data-first: the target and the URL.
   *
   * **Example** (Leaving a script on the API host uncounted)
   *
   * ```ts
   * import { countsAgainstBudget } from "./RequestGuard.rules.ts"
   *
   * countsAgainstBudget({ apiHost: "app.test", apiPaths: ["/api/"] }, new URL("https://app.test/assets/index.js"))
   * // => false
   * ```
   */
  (target: Pick<Target, "apiHost" | "apiPaths">, url: URL): boolean
} = dual(
  2,
  (target: Pick<Target, "apiHost" | "apiPaths">, url: URL): boolean =>
    url.host === target.apiHost &&
    (target.apiPaths === undefined || A.some(target.apiPaths, (prefix) => Str.startsWith(prefix)(url.pathname)))
)

/** Apply the target policy to one request. No network or clock access occurs here.
 * @category getters
 */
export const guard = ({
  target,
  records,
  req,
  schema,
  allowRecordWrite
}: {
  readonly target: Target
  readonly records: RecordList
  readonly req: GuardRequest
  readonly schema?: GraphQLSchema | undefined
  readonly allowRecordWrite?: boolean | undefined
}): Decision => {
  const url = URL.parse(req.url)
  if (url === null) return refuse("Invalid URL")
  const decision = decide({ target, records, req, url, schema, allowRecordWrite })
  if (!Decision.guards.Pass(decision)) return decision
  if (countsAgainstBudget(target, url) && req.apiRequestsLastMinute >= target.pace.requestsPerMinute)
    return Decision.cases.Hold.make({ reason: "API request limit" })
  if (req.elapsedSincePreviousActionMs !== undefined && req.elapsedSincePreviousActionMs < target.pace.actionIntervalMs)
    return Decision.cases.Hold.make({ reason: "Action interval" })
  return decision
}
