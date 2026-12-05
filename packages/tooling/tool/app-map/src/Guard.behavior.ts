/**
 * Decide authorization before applying rate limits. The caller accounts only for released requests.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { GraphQLSchema } from "graphql"

import { judgeGraphql } from "./Graphql.rules.ts"
import { Decision, judgeRule, pass, refuse } from "./Guard.rules.ts"
import type { GuardRequest } from "./Guard.schema.ts"
import type { Target, RecordList } from "./Target.schema.ts"

const json = S.decodeUnknownOption(S.fromJsonString(S.Json))
const readJson = (body: string): unknown => {
  const decoded = json(body)
  return decoded._tag === "Some" ? decoded.value : undefined
}

const envelopeFromUrl = (url: URL): unknown => {
  const args: Record<string, unknown> = {}
  for (const [key, value] of url.searchParams) {
    if (!["query", "variables", "operationName", "extensions"].includes(key) || R.has(args, key)) return undefined
    args[key] = key === "variables" || key === "extensions" ? readJson(value) : value
    if (args[key] === undefined) return undefined
  }
  return args
}

const bindings = ({ template, path }: { readonly template: string; readonly path: string }) => {
  const segments = template.split("/")
  const values = path.split("/")
  if (segments.length !== values.length) return undefined
  const params: Record<string, string> = {}
  for (const [i, segment] of segments.entries()) {
    const value = values[i]
    if (value === undefined) return undefined
    if (segment.startsWith(":") && /^:[a-zA-Z_]\w*$/.test(segment) && /^[A-Za-z0-9_-]+$/.test(value))
      params[segment.slice(1)] = value
    else if (segment !== value) return undefined
  }
  return params
}

const decide = ({
  target,
  records,
  req,
  url,
  schema
}: {
  readonly target: Target
  readonly records: RecordList
  readonly req: GuardRequest
  readonly url: URL
  readonly schema?: GraphQLSchema | undefined
}): Decision => {
  const socket = url.protocol === "wss:" || url.protocol === "ws:"
  if (
    req.socket !== socket ||
    (!socket && !["http:", "https:"].includes(url.protocol)) ||
    (!["https:", "wss:"].includes(url.protocol) && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) ||
    url.username ||
    url.password ||
    !target.hosts.includes(url.host) ||
    /(?:^|[.-])(?:staging|support)(?:[.-]|$)/i.test(url.hostname)
  )
    return refuse("Origin is outside the target")
  // Encoded or ambiguous paths can route differently at the proxy and at the application.
  if (
    /[%;\\]|\/\//.test(url.pathname) ||
    /\.map(?:$|\/)/i.test(url.pathname) ||
    target.denyPaths.some(
      (p) => p === "/" || url.pathname === p || url.pathname.startsWith(p.endsWith("/") ? p : p + "/")
    )
  )
    return refuse("Denied path")
  const headers = R.fromEntries(A.map(R.toEntries(req.headers), ([k, v]) => [k.toLowerCase(), v] as const))
  if (
    R.keys(headers).some((name) => /(?:method-override|http-method|original-url|rewrite-url)/.test(name)) ||
    url.searchParams.has("_method")
  )
    return refuse("Request override")
  const type = (headers["content-type"] ?? "").split(";")[0]?.trim().toLowerCase()
  const api = url.host === target.apiHost
  if (api && target.graphqlPaths.includes(url.pathname)) {
    if (!schema || (!socket && !["POST", "GET"].includes(req.method)))
      return refuse("GraphQL schema or transport unavailable")
    let body: unknown
    if (socket) {
      const frame = readJson(req.body ?? "")
      if (!P.isRecord(frame) || !["subscribe", "start"].includes(String(frame.type)))
        return refuse("Unsupported socket frame")
      body = frame.payload
    } else if (req.method === "GET" && req.body === undefined) body = envelopeFromUrl(url)
    else if (req.method === "POST" && !url.search && type === "application/json") body = readJson(req.body ?? "")
    else if (req.method === "POST" && !url.search && type === "application/graphql") body = { query: req.body }
    else return refuse("Unsupported GraphQL envelope")
    return judgeGraphql({ ctx: { target, records, schema, method: req.method, socket }, envelope: body })
  }
  if (
    target.graphqlPaths.some((path) => path.toLowerCase() === url.pathname.replace(/\/+$/, "").toLowerCase()) ||
    ["query", "operationName", "variables", "extensions"].some((key) => url.searchParams.has(key))
  )
    return refuse("Unrecognized GraphQL endpoint")
  if (socket) return refuse("Unlisted socket")
  if (["GET", "HEAD", "OPTIONS"].includes(req.method) && req.body === undefined) return pass
  if (!api || url.search || (req.body !== undefined && type !== "application/json"))
    return refuse("Unsupported HTTP write")
  const matches = A.flatMap(target.rules, (rule) => {
    if (rule.address._tag !== "Http" || rule.address.method !== req.method) return []
    const route = bindings({ template: rule.address.route, path: url.pathname })
    return route === undefined ? [] : [{ rule, route }]
  })
  const [match] = matches
  if (!match || matches.length !== 1) return refuse("Unlisted HTTP request")
  const body = req.body === undefined ? {} : readJson(req.body)
  return P.isRecord(body)
    ? judgeRule({ target, records, rule: match.rule, args: { body, route: match.route }, schemaIds: [] })
    : refuse("Invalid HTTP body")
}

/** Apply the target policy to one request. No network or clock access occurs here.
 * @category combinators
 */
export const guard = ({
  target,
  records,
  req,
  schema
}: {
  readonly target: Target
  readonly records: RecordList
  readonly req: GuardRequest
  readonly schema?: GraphQLSchema | undefined
}): Decision => {
  const url = URL.parse(req.url)
  if (!url) return refuse("Invalid URL")
  const decision = decide({ target, records, req, url, schema })
  if (decision._tag !== "Pass") return decision
  if (url.host === target.apiHost && req.apiRequestsLastMinute >= target.pace.requestsPerMinute)
    return Decision.cases.Hold.make({ reason: "API request limit" })
  if (req.elapsedSincePreviousActionMs !== undefined && req.elapsedSincePreviousActionMs < target.pace.actionIntervalMs)
    return Decision.cases.Hold.make({ reason: "Action interval" })
  return decision
}
