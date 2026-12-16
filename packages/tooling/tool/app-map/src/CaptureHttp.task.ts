/**
 * Intercept HTTP in the owned mapping browser before bringing it online.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { GraphQLSchema } from "graphql"
import type { APIResponse, BrowserContext } from "playwright-core"

import { JsonValue } from "@beep/schema/Wire"

import type { HeldReply, HeldRequest } from "./BrowserGuard.task.ts"
import { holdBrowser } from "./BrowserGuard.task.ts"
import { bindBusinessRoute, businessRoute } from "./CaptureHttpBinding.rules.ts"
import type { Refusal } from "./CaptureRefusals.task.ts"
import { Decision, refuse } from "./Guard.rules.ts"
import { GuardRequest } from "./Guard.schema.ts"
import type { RecordJournalShape } from "./RecordJournal.service.ts"
import { RecordJournalError } from "./RecordJournal.service.ts"
import { guard, identityHostAt, signingInAt } from "./RequestGuard.rules.ts"
import type { SessionPace } from "./SessionPace.task.ts"
import type { Target } from "./Target.schema.ts"
import { RecordList } from "./Target.schema.ts"

// A call may wait on the server before it answers: the own app's confirm waits up to 10 s for its stored rows.
const deadlineMs = 15000
const incompleteReply = "HTTP transport did not return a complete reply"
const bodyLimit = 256 * 1024
const utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })
const encoder = new TextEncoder()
// One JSON text as the guard and the server both read it: decoded, then written back in canonical form.
const canonicalJson = (text: string) =>
  O.flatMap(JsonValue.FromJson.decodeOption(text), (value) => Result.getSuccess(JsonValue.FromJson.encodeResult(value)))
const jsonType = /^application\/json(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?$/i
const graphqlType = /^application\/graphql(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?$/i
const ndjsonMedia = /^application\/x-ndjson(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?$/i
const formMedia = /^application\/x-www-form-urlencoded(?:\s*;\s*charset\s*=\s*(?:"utf-8"|utf-8))?$/i
const readMethod = (method: string) => A.contains(["GET", "HEAD", "OPTIONS"], method)
const requestHeaders = HashSet.make(
  "accept",
  "accept-charset",
  "accept-encoding",
  "accept-language",
  "access-control-request-headers",
  "access-control-request-method",
  "access-control-request-private-network",
  "apollo-client-name",
  "apollo-client-version",
  "apollo-require-preflight",
  "authorization",
  "cache-control",
  "connection",
  "content-language",
  "content-length",
  "content-type",
  "cookie",
  "dnt",
  "host",
  "if-match",
  "if-modified-since",
  "if-none-match",
  "if-range",
  "if-unmodified-since",
  "origin",
  "pragma",
  "priority",
  "range",
  "referer",
  "sec-fetch-dest",
  "sec-fetch-mode",
  "sec-fetch-site",
  "sec-fetch-storage-access",
  "sec-fetch-user",
  "sec-gpc",
  "upgrade-insecure-requests",
  "user-agent",
  "x-csrf-token",
  "x-requested-with",
  "x-xsrf-token"
)
const clientHint = /^sec-ch-ua(?:-[a-z-]+)?$/u
const responseTransportHeader =
  /^(?:connection|content-encoding|content-length|keep-alive|set-cookie|te|trailer|transfer-encoding|upgrade)$/i

interface Owner {
  readonly context: BrowserContext
  readonly target: Target
  readonly pace: SessionPace
  readonly journal?: RecordJournalShape | undefined
  readonly schema?: GraphQLSchema | undefined
  readonly onRefusal: Refusal
  // Say a line in the terminal, such as a read that passed on its shape alone.
  readonly say?: ((line: string) => void) | undefined
  readonly stop: (reason: string) => void
  // True once the session's stop has fired, from any refusal of either launch: nothing is released after it.
  readonly isStopped?: (() => boolean) | undefined
  readonly mayWrite: () => boolean
  // True only while the person signs in on the first launch.
  readonly signingIn?: (() => boolean) | undefined
  // Run before a request is answered, such as attaching the stream recorder to an event source's frame.
  readonly observe?: ((request: HeldRequest) => Effect.Effect<void, string>) | undefined
  // Aborted once the browser may release nothing more (the sign-in browser's landing check): every transport the
  // handler started is cancelled, and none starts after it.
  readonly released?: AbortSignal | undefined
}

const graphQlEndpoint = ({ target, url }: { readonly target: Target; readonly url: URL | null }) =>
  url?.host === target.apiHost && A.contains(target.graphqlPaths, url.pathname)

const methods = ["GET", "HEAD", "OPTIONS", "POST", "PUT", "PATCH", "DELETE"]
// After sign-in, only a read follows a redirect, and only to one of the target's hosts or its sign-in host.
const redirectedReads = ["GET", "HEAD"]

const unsupportedRouting = ({
  request,
  url,
  method,
  signingIn
}: {
  readonly request: HeldRequest
  readonly url: URL
  readonly method: string
  readonly signingIn: boolean
}) =>
  url.href !== request.url ||
  Str.isNonEmpty(url.hash) ||
  !A.contains(methods, method) ||
  // A hop the transport answered with a redirect, which it does while the person signs in, and for a read after.
  (request.redirected && !signingIn && !A.contains(redirectedReads, method))

const allowedHeader = ({ target, key }: { readonly target: Target; readonly key: string }) =>
  HashSet.has(requestHeaders, key) || clientHint.test(key) || A.contains(target.capture.requestHeaders ?? [], key)

const unframedValue = ({ key, value, url }: { readonly key: string; readonly value: string; readonly url: URL }) =>
  /[\r\n\0]/u.test(value) ||
  (key === "host" && value !== url.host) ||
  (key === "connection" && !/^(?:keep-alive|close)$/i.test(value))

const pickHeaders = ({
  pairs,
  target,
  url,
  anyName
}: {
  readonly pairs: ReadonlyArray<{ readonly name: string; readonly value: string }>
  readonly target: Target
  readonly url: URL
  // An identity provider's own pages send headers of their own; their names pass, their framing is still checked.
  readonly anyName: boolean
  // The headers, or the name of the first one refused: a name is never a secret, and it says what to list.
}): Result.Result<Record<string, string>, string> => {
  const headers: Record<string, string> = R.empty<string, string>()
  for (const { name, value } of pairs) {
    const key = Str.toLowerCase(name)
    if (!(anyName || allowedHeader({ target, key })) || R.has(headers, key) || unframedValue({ key, value, url }))
      return Result.fail(key)
    headers[key] = value
  }
  return Result.succeed(headers)
}

const incompleteBody = ({ raw, length }: { readonly raw: Buffer | null; readonly length: string | undefined }) =>
  length !== undefined && (!/^\d+$/u.test(length) || Number(length) !== (raw?.length ?? 0))

const missingBody = ({
  raw,
  method,
  type,
  length
}: {
  readonly raw: Buffer | null
  readonly method: string
  readonly type: string
  readonly length: string | undefined
}) => raw === null && !readMethod(method) && Str.isNonEmpty(type) && length !== "0"

const checkBody = ({
  raw,
  method,
  headers
}: {
  readonly raw: Buffer | null
  readonly method: string
  readonly headers: Record<string, string>
}): Effect.Effect<void, string> => {
  const length = headers["content-length"]
  if (incompleteBody({ raw, length })) return Effect.fail("Incomplete HTTP body")
  if (missingBody({ raw, method, type: headers["content-type"] ?? "", length }))
    return Effect.fail("HTTP body unavailable")
  return Effect.void
}

// Supply a fresh framing header for the exact bytes sent. An empty cookie header preserves browser omission.
const reframe = (headers: Record<string, string>) => {
  delete headers["content-length"]
  delete headers.connection
  delete headers.host
  headers.cookie ??= ""
}

const guardRequest = ({
  url,
  method,
  headers,
  body,
  signingIn
}: {
  readonly url: URL
  readonly method: string
  readonly headers: Record<string, string>
  readonly body: string | undefined
  readonly signingIn: boolean
}) =>
  GuardRequest.make({
    url: url.href,
    method,
    headers,
    ...(body === undefined ? {} : { body }),
    socket: false,
    apiRequestsLastMinute: 0,
    ...(signingIn ? { signingIn } : {})
  })

const captureRequest = Effect.fn("Map.captureHttpRequest")(function* ({
  request,
  graphql,
  target,
  signingIn
}: {
  readonly request: HeldRequest
  readonly graphql: boolean
  readonly target: Target
  readonly signingIn: boolean
}): Effect.fn.Return<GuardRequest, string> {
  const url = URL.parse(request.url)
  const method = request.method
  if (url === null || unsupportedRouting({ request, url, method, signingIn }))
    return yield* Effect.fail("Unsupported HTTP routing")
  const pairs = A.map(R.toEntries(request.headers), ([name, value]) => ({ name, value }))
  const identity = identityHostAt({ target, req: { signingIn }, url })
  const picked = pickHeaders({ pairs, target, url, anyName: identity })
  if (Result.isFailure(picked))
    return yield* Effect.fail("Unsupported HTTP routing or framing header: " + picked.failure)
  const headers = picked.success

  const raw = request.body === undefined ? null : Buffer.from(request.body)
  yield* checkBody({ raw, method, headers })
  const type = headers["content-type"] ?? ""
  reframe(headers)

  const asWritten = identity || signingInAt(target, { signingIn }, url)
  const body = yield* requestBody({ raw, method, type, graphql, asWritten })
  return guardRequest({ url, method, headers, body, signingIn })
})

// A sign-in form, and an identity provider's, is sent as written; it is never recorded.
const requestBody = ({
  asWritten,
  ...input
}: {
  readonly raw: Buffer | null
  readonly method: string
  readonly type: string
  readonly graphql: boolean
  readonly asWritten: boolean
}) => (asWritten ? signInBody(input) : decodeBody(input))

const unsupportedBody = ({ raw, method }: { readonly raw: Buffer; readonly method: string }) =>
  readMethod(method) || raw.length > bodyLimit

const decodeBody = Effect.fn("Map.decodeCaptureHttpBody")(function* (input: {
  readonly raw: Buffer | null
  readonly method: string
  readonly type: string
  readonly graphql: boolean
}): Effect.fn.Return<string | undefined, string> {
  const { raw, method, type, graphql } = input
  if (raw === null) return undefined
  if (unsupportedBody({ raw, method })) return yield* Effect.fail("Unsupported HTTP body")
  const text = yield* Effect.try({ try: () => utf8.decode(raw), catch: () => "Invalid UTF-8 HTTP body" })
  if (graphql && graphqlType.test(type)) return text
  return yield* canonicalBody({ text, type })
})

// The body as the guard and the server both read it: a stream of JSON lines with each line canonical, as the guard
// judges it line by line under a call rule naming the route, a form, or one canonical JSON value. Any other type is
// refused.
const canonicalBody = (input: { readonly text: string; readonly type: string }): Effect.Effect<string, string> => {
  const { text, type } = input
  if (ndjsonMedia.test(type)) {
    const lines = A.map(A.filter(Str.split(text, "\n"), Str.isNonEmpty), (line) => canonicalJson(line))
    return A.isReadonlyArrayNonEmpty(lines) && A.every(lines, O.isSome)
      ? Effect.succeed(A.join(A.getSomes(lines), "\n") + "\n")
      : Effect.fail("Invalid HTTP NDJSON body")
  }
  // A form is sent as the guard reads it, one key and value at a time.
  if (formMedia.test(type)) return Effect.succeed(new URLSearchParams(text).toString())
  if (!jsonType.test(type)) return Effect.fail("Unsupported HTTP media type")
  return Effect.fromOption(canonicalJson(text)).pipe(Effect.mapError(() => "Invalid HTTP JSON body"))
}

const signInBody = Effect.fn("Map.decodeSignInHttpBody")(function* (input: {
  readonly raw: Buffer | null
  readonly method: string
}): Effect.fn.Return<string | undefined, string> {
  const { raw, method } = input
  if (raw === null) return undefined
  if (unsupportedBody({ raw, method })) return yield* Effect.fail("Unsupported HTTP body")
  return yield* Effect.try({ try: () => utf8.decode(raw), catch: () => "Invalid UTF-8 HTTP body" })
})

const redirect = (status: number) => status >= 300 && status < 400 && status !== 304
const loopback = (url: URL) => A.contains(["localhost", "127.0.0.1", "[::1]"], url.hostname)
const plainTransport = (url: URL) =>
  Str.isEmpty(url.username) &&
  Str.isEmpty(url.password) &&
  (url.protocol === "https:" || (url.protocol === "http:" && loopback(url)))
// While the person signs in, a redirect may move the browser to a sign-in or identity host or one of the target's hosts.
const signInDestination = ({ target, to }: { readonly target: Target; readonly to: URL }) =>
  A.contains(target.hosts, to.host) ||
  A.contains(target.capture.session?.signInHosts ?? [], to.host) ||
  A.contains(target.capture.session?.identityHosts ?? [], to.host)

// After sign-in, a read is redirected only to one of the target's hosts or its sign-in host; the browser's next request
// is judged by the guard like any other.
const readDestination = ({ target, to }: { readonly target: Target; readonly to: URL }) =>
  A.contains(target.hosts, to.host) || A.contains(target.capture.session?.signInHosts ?? [], to.host)

const redirectsTo = ({
  target,
  from,
  response,
  destination
}: {
  readonly target: Target
  readonly from: string
  readonly response: APIResponse
  readonly destination: (input: { readonly target: Target; readonly to: URL }) => boolean
}): boolean => {
  const location = response.headers()["location"]
  const to = location === undefined ? null : URL.parse(location, from)
  return to !== null && plainTransport(to) && destination({ target, to })
}

const followsRedirect = (input: {
  readonly target: Target
  readonly req: GuardRequest
  readonly response: APIResponse
  readonly signingIn: boolean
}): boolean => {
  const at = { target: input.target, from: input.req.url, response: input.response }
  return input.signingIn
    ? redirectsTo({ ...at, destination: signInDestination })
    : A.contains(redirectedReads, input.req.method) && redirectsTo({ ...at, destination: readDestination })
}

// A call the guard passed as a stream of JSON lines may be answered by one; any other stream is refused.
const ndjsonReply = ({ req, headers }: { readonly req: GuardRequest; readonly headers: Record<string, string> }) =>
  ndjsonMedia.test(R.get(req.headers, "content-type").pipe(O.getOrElse(() => ""))) &&
  ndjsonMedia.test(headers["content-type"] ?? "")

const streaming = (headers: Record<string, string>) =>
  /^(?:text\/event-stream|multipart\/|application\/(?:json-seq|x-ndjson|stream\+json))/i.test(
    headers["content-type"] ?? ""
  )

// A redirect the guard does not follow, or a stream that is not the JSON lines the call asked for, is withheld.
const unsupportedReply = (input: {
  readonly target: Target
  readonly req: GuardRequest
  readonly response: APIResponse
  readonly signingIn: boolean
}): boolean =>
  (redirect(input.response.status()) && !followsRedirect(input)) ||
  (streaming(input.response.headers()) && !ndjsonReply({ req: input.req, headers: input.response.headers() }))

// A read passed on its shape alone is said with its origin and path, never its query, headers or body.
const sayUnchecked = (input: {
  readonly say: ((line: string) => void) | undefined
  readonly url: string
  readonly unchecked: ReadonlyArray<string> | undefined
}): void => {
  if (input.say === undefined || input.unchecked === undefined) return
  const at = URL.parse(input.url)
  input.say(
    `Passed a read on its shape alone at ${at === null ? input.url : at.origin + at.pathname}: ${A.join(input.unchecked, "; ")}`
  )
}

// A transport started before `released` is aborted, and none starts after it: a request the browser held is never
// carried to its server once the handler may release nothing more.
const fetchReply = <A, E>({
  context,
  req,
  released,
  use
}: {
  readonly context: BrowserContext
  readonly req: GuardRequest
  readonly released: AbortSignal | undefined
  readonly use: (response: APIResponse) => Effect.Effect<A, E>
}) =>
  Effect.acquireUseRelease(
    Effect.suspend(() =>
      // A request released before it is sent is never sent.
      released?.aborted === true
        ? Effect.fail(incompleteReply)
        : Effect.tryPromise({
            try: () =>
              context.request.fetch(req.url, {
                ...(released === undefined ? {} : { signal: released }),
                method: req.method,
                headers: req.headers,
                ...(req.body === undefined ? {} : { data: Buffer.from(req.body, "utf8") }),
                timeout: deadlineMs,
                maxRedirects: 0,
                maxRetries: 0,
                failOnStatusCode: false
              }),
            catch: () => incompleteReply
          })
    ),
    use,
    (response) =>
      Effect.tryPromise({ try: () => response.dispose(), catch: () => "Could not release HTTP reply" }).pipe(
        Effect.ignore({ log: "Debug", message: "An HTTP reply was not released; the context's close releases it" })
      )
  )

// A page may let go of a request while capture answers it (a fetch it aborted, a page it left). The browser then has
// no request to answer, and nothing of it can be sent: the browser releases a held request only on capture's word.
const fulfill = ({
  request,
  reply
}: {
  readonly request: HeldRequest
  readonly reply: HeldReply
}): Effect.Effect<void, string> =>
  request
    .fulfill(reply)
    .pipe(Effect.ignore({ log: "Debug", message: "The page let go of a request before its reply was delivered" }))

// A reply capture makes up for a page on another origin names that origin, as its server's own replies do: without
// it the browser hides the reply from the page, which never learns it was refused or asked for its full query.
const crossOrigin = (request: HeldRequest): Record<string, string> => {
  const origin = A.findFirst(R.toEntries(request.headers), ([name]) => Str.toLowerCase(name) === "origin").pipe(
    O.map(([, value]) => value)
  )
  const own = URL.parse(request.url)?.origin
  return O.isNone(origin) || origin.value === own || origin.value === "null"
    ? R.empty<string, string>()
    : {
        "access-control-allow-origin": origin.value,
        "access-control-allow-credentials": "true",
        vary: "Origin"
      }
}

const jsonReply = ({
  status,
  json,
  request
}: {
  readonly status: number
  readonly json: S.Json
  readonly request: HeldRequest
}): HeldReply => ({
  status,
  headers: { "content-type": "application/json", ...crossOrigin(request) },
  body: encoder.encode(
    JsonValue.FromJson.encodeResult(json).pipe(
      Result.getSuccess,
      O.getOrElse(() => "{}")
    )
  )
})

const replyBytes = (response: APIResponse) =>
  Effect.tryPromise({ try: () => response.body(), catch: () => "Could not read HTTP reply" })

// The browser gets the server's reply as the transport received it, less the headers of the transport itself.
const browserReply = ({ response, body }: { readonly response: APIResponse; readonly body: Buffer }): HeldReply => ({
  status: response.status(),
  headers: R.filter(response.headers(), (_, key) => !responseTransportHeader.test(key)),
  body
})

type BusinessMatch = NonNullable<ReturnType<typeof businessRoute>>

// A request to a sign-in or identity host while the person signs in is never a business write.
const businessMatch = ({ target, req }: { readonly target: Target; readonly req: GuardRequest }) => {
  const at = URL.parse(req.url)
  return at !== null && (signingInAt(target, req, at) || identityHostAt({ target, req, url: at }))
    ? undefined
    : businessRoute({ target, req })
}

// The contexts whose every request capture answers in its server's place. Compared by reference: an effect hash set
// would hash a Playwright object by walking its whole client graph.
const answered = MutableRef.make<ReadonlyArray<BrowserContext>>([])

/**
 * Whether capture answers every request of this context in its server's place, so the browser's own record of a reply
 * is never a transmission
 *
 * @category predicates
 */
export const answeredByCapture = (context: BrowserContext): boolean =>
  answered.pipe(
    MutableRef.get,
    A.some((entry) => entry === context)
  )

/**
 * Install the final HTTP handler on an owned offline context's browser. The owner enables networking after
 * installation and supplies its current recording gate. Every request of every target of the browser (each page,
 * popup, frame and worker) is held by the browser-wide guard; the context's authenticated API transport carries each
 * admitted one once, with redirects and retries disabled, and its reply is given to the browser in the server's
 * place. The context must keep the owned browser's launch settings.
 *
 * @category programs
 */
export const installCaptureHttp = Effect.fn("Map.installCaptureHttp")(function* (
  owner: Owner
): Effect.fn.Return<void, string> {
  const { context, target, pace, journal, schema } = owner
  const empty = RecordList.make({ target: target.id, entries: [] })
  let stopped = false
  const stop = (reason: string) => {
    if (stopped) return
    stopped = true
    owner.stop(reason)
  }
  // The handler's own stop, or the session's: either holds back every request after it.
  const halted = () => stopped || owner.isStopped?.() === true

  const handle = Effect.fn("Map.handleCaptureHttp")(function* (request: HeldRequest): Effect.fn.Return<void, string> {
    const graphql = graphQlEndpoint({ target, url: URL.parse(request.url) })
    const withheld = (reason: string) => {
      owner.onRefusal({ key: graphql ? "GraphQL" : "HTTP", reason, url: request.url, method: request.method })
      return graphql
        ? fulfill({
            request,
            reply: jsonReply({
              request,
              status: 403,
              json: { errors: [{ message: "Request refused", extensions: { code: "FORBIDDEN" } }] }
            })
          })
        : // A page that let go of the request first (a navigation, an aborted fetch) has nothing left to refuse, and
          // nothing of it was sent.
          request
            .fail("BlockedByClient")
            .pipe(Effect.ignore({ log: "Debug", message: "The page let go of a request before it was refused" }))
    }
    const decide = ({
      req,
      records,
      count,
      allowRecordWrite
    }: {
      readonly req: GuardRequest
      readonly records: RecordList
      readonly count: number
      readonly allowRecordWrite: boolean
    }) =>
      halted()
        ? refuse("Capture session stopped")
        : guard({
            target,
            schema,
            records,
            allowRecordWrite,
            // Until the recording browser may write, a listed call is sent only when its rule reads, or signs in.
            req: GuardRequest.make(Struct.assign(req, { apiRequestsLastMinute: count, writesHeld: !owner.mayWrite() }))
          })

    // A write the journal could not confirm stops the session, unless the guard refused it.
    const unconfirmed = Effect.fnUntraced(function* (
      error: RecordJournalError | string
    ): Effect.fn.Return<void, string> {
      if (RecordJournalError.is(error) && Decision.guards.Refuse(error.decision))
        return yield* withheld(error.decision.reason)
      stop("Business write could not be confirmed")
      return yield* withheld("Business write could not be confirmed")
    })

    const business = Effect.fnUntraced(function* ({
      matched,
      req
    }: {
      readonly matched: BusinessMatch
      readonly req: GuardRequest
    }): Effect.fn.Return<void, string> {
      if (journal === undefined || !owner.mayWrite())
        return yield* withheld("Business writes require verified recording")
      const bound = yield* Effect.result(bindBusinessRoute({ matched, req }))
      if (Result.isFailure(bound)) return yield* withheld(bound.failure)
      const binding = bound.success
      let reply: ReturnType<typeof browserReply> | undefined
      const sendBusiness = Effect.fn("Map.sendBusinessHttp")(function* ({
        authorize,
        outgoing,
        records
      }: {
        readonly authorize: (count: number) => Decision
        readonly outgoing: GuardRequest
        readonly records: RecordList
      }): Effect.fn.Return<ReadonlyArray<{ readonly id: string; readonly version?: string }>, string> {
        const admission = yield* pace.request(outgoing.url, authorize)
        if (!Decision.guards.Pass(admission) || halted() || !owner.mayWrite())
          return yield* Effect.fail("Capture stopped before transport")
        return yield* fetchReply({
          context,
          req: outgoing,
          released: owner.released,
          use: Effect.fnUntraced(function* (response): Effect.fn.Return<
            ReadonlyArray<{ readonly id: string; readonly version?: string }>,
            string
          > {
            const headers = response.headers()
            if (redirect(response.status()) || streaming(headers) || !jsonType.test(headers["content-type"] ?? ""))
              return yield* Effect.fail("Unsupported business response")
            const bytes = yield* replyBytes(response)
            if (bytes.length > bodyLimit) return yield* Effect.fail("Unsupported business response size")
            const text = yield* Effect.try({
              try: () => utf8.decode(bytes),
              catch: () => "Invalid business response"
            })
            const receipt = binding.receipt({ status: response.status(), text, records })
            if (receipt === undefined) return yield* Effect.fail("Business response did not confirm the write")
            reply = browserReply({ response, body: bytes })
            return receipt
          })
        })
      })
      const written = yield* Effect.result(
        journal.write({
          requestId: SecureRandom.uuidV4Unsafe(),
          operation: binding.operation,
          action: binding.action,
          ids: binding.ids,
          prepare: ({ records, name }) => {
            const body = binding.bodyFor(name)
            if (O.isNone(body)) return { decision: refuse("Could not prepare the generated name"), send: Effect.void }
            const outgoing =
              body.value === undefined ? req : GuardRequest.make(Struct.assign(req, { body: body.value }))
            return {
              decision: owner.mayWrite()
                ? decide({ req: outgoing, records, count: 0, allowRecordWrite: true })
                : refuse("Business writes require verified recording"),
              send: sendBusiness({
                authorize: (count) =>
                  owner.mayWrite()
                    ? decide({ req: outgoing, records, count, allowRecordWrite: true })
                    : refuse("Business writes require verified recording"),
                outgoing,
                records
              })
            }
          }
        })
      )
      if (Result.isFailure(written)) return yield* unconfirmed(written.failure)
      if (reply === undefined) return yield* Effect.fail("Business write reply missing")
      return yield* fulfill({ request, reply })
    })

    const release = Effect.fnUntraced(function* ({
      req,
      signingIn
    }: {
      readonly req: GuardRequest
      readonly signingIn: boolean
    }): Effect.fn.Return<void, string> {
      const records =
        journal === undefined
          ? empty
          : yield* journal.read.pipe(Effect.mapError(() => "Could not read the record journal"))
      const decision = yield* pace.request(req.url, (count) => decide({ req, records, count, allowRecordWrite: false }))
      if (Decision.guards.PersistedQueryNotFound(decision))
        return yield* fulfill({
          request,
          reply: jsonReply({
            request,
            status: 200,
            json: { errors: [{ message: "PersistedQueryNotFound", extensions: { code: "PERSISTED_QUERY_NOT_FOUND" } }] }
          })
        })
      if (!Decision.guards.Pass(decision)) return yield* withheld(decision.reason)
      if (halted()) return yield* withheld("Capture session stopped")
      sayUnchecked({ say: owner.say, url: req.url, unchecked: decision.unchecked })
      return yield* fetchReply({
        context,
        req,
        released: owner.released,
        use: (response) =>
          unsupportedReply({ target, req, response, signingIn })
            ? withheld("Unsupported HTTP response routing or stream")
            : replyBytes(response).pipe(
                Effect.flatMap((body) => fulfill({ request, reply: browserReply({ response, body }) }))
              )
      })
    })

    if (halted()) return yield* withheld("Capture session stopped")
    if (owner.observe !== undefined) yield* owner.observe(request)
    const signingIn = owner.signingIn?.() === true
    const captured = yield* Effect.result(captureRequest({ request, graphql, target, signingIn }))
    if (Result.isFailure(captured)) return yield* withheld(captured.failure)
    const req = captured.success
    const matched = businessMatch({ target, req })
    return matched === undefined ? yield* release({ req, signingIn }) : yield* business({ matched, req })
  })

  MutableRef.update(answered, A.append(context))
  yield* holdBrowser({
    owner: context,
    // A page, frame or worker that ran while the guard installed closes the browser and is named as a refusal.
    onRefusal: (refused) =>
      owner.onRefusal({
        key: refused.method === "TARGET" ? "TARGET" : "HTTP",
        reason: refused.reason,
        url: refused.url,
        method: refused.method
      }),
    handle: (request) =>
      handle(request).pipe(
        Effect.catchCause((cause) =>
          Effect.sync(() => {
            // A browser already halted (the sign-in browser once its landing check passed) cancels what it carried.
            if (halted()) return
            // Which request, and the first failure's words: its query, headers and body are never said.
            const at = URL.parse(request.url)
            const why = cause.pipe(
              Cause.prettyErrors,
              A.head,
              O.map((error) => error.message),
              O.getOrElse(() => "no reason given")
            )
            owner.say?.(
              `Could not settle ${request.method} ${at === null ? "an unreadable address" : at.origin + at.pathname}: ${why}`
            )
            stop("HTTP handler could not settle the intercepted request")
          }).pipe(
            Effect.andThen(
              request
                .fail("Failed")
                .pipe(
                  Effect.ignore({ log: "Debug", message: "An intercepted request was already settled when failed" })
                )
            )
          )
        )
      )
  })
})
