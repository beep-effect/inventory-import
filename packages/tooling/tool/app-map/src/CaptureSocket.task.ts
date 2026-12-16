/**
 * Guard browser WebSocket connections and messages before they reach a GraphQL server.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Queue from "effect/Queue"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { GraphQLSchema } from "graphql"
import type { BrowserContext, WebSocketRoute } from "playwright-core"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { Refusal } from "./CaptureRefusals.task.ts"
import { ignoredSocket } from "./CaptureRefusals.task.ts"
import { Decision } from "./Guard.rules.ts"
import { GuardRequest } from "./Guard.schema.ts"
import type { RecordJournalShape } from "./RecordJournal.service.ts"
import { guard } from "./RequestGuard.rules.ts"
import type { SessionPace } from "./SessionPace.task.ts"
import { hasDuplicateKeys } from "./StrictJson.rules.ts"
import type { Target } from "./Target.schema.ts"
import { RecordList } from "./Target.schema.ts"
import { $I } from "./internal/identity.ts"
import { routeWebSockets } from "./internal/routes.ts"

class GraphqlFrame extends S.Opaque<GraphqlFrame, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.String.pipe(S.annotateKey({ description: "The GraphQL WebSocket protocol's message type" })),
    id: S.optionalKey(S.NonEmptyString.check(S.isMaxLength(128))).pipe(
      S.annotateKey({ description: "The operation the message belongs to" })
    ),
    payload: S.optionalKey(S.Json).pipe(S.annotateKey({ description: "The message's payload, as sent" }))
  }).pipe($I.annotate("GraphqlFrame", { description: "One GraphQL WebSocket message, in either protocol" }))
) {
  static readonly FromJson = S.fromJsonString(GraphqlFrame).pipe(
    withStatics((codec) => ({ encodeResult: S.encodeResult(codec) }))
  )
}

// A live read as its socket's address names it: the RPC's id, tag and payload, where to resume, and its trace.
class LiveRead extends S.Opaque<LiveRead, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.Union([S.Int, S.NonEmptyString]).pipe(S.annotateKey({ description: "The read's request id" })),
    tag: S.NonEmptyString.pipe(S.annotateKey({ description: "The read's RPC tag, such as ImportStatus.watch" })),
    payload: S.Json.pipe(S.annotateKey({ description: "The read's payload, as sent" })),
    cursor: S.optionalKey(S.Finite).pipe(S.annotateKey({ description: "The position to resume after" })),
    traceId: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The trace the read belongs to" })),
    spanId: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The span the read belongs to" })),
    sampled: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Whether the trace is sampled" }))
  }).pipe($I.annotate("LiveRead", { description: "A live read named in its socket's address" }))
) {}

const liveReadJson = S.fromJsonString(LiveRead).pipe(
  withStatics((codec) => ({ decodeOption: S.decodeOption(codec), encodeOption: S.encodeOption(codec) }))
)
const decodeLiveRead = (text: string): O.Option<LiveRead> =>
  liveReadJson.decodeOption(text, { onExcessProperty: "error" })
// The query parameter in which the model transport names a socket's live read.
const liveReadParam = "read"
const isScalar = S.is(S.Union([S.String, S.Finite, S.Boolean, S.Null]))

// The listed live read a frame or an address names, if it names one: strict JSON, no key twice, no field unknown.
const listedRead = ({ text, reads }: { readonly text: string | null; readonly reads: ReadonlyArray<string> }) =>
  text !== null && text.length <= maximumFrameLength && !hasDuplicateKeys(text)
    ? O.filter(decodeLiveRead(text), (read) => A.contains(reads, read.tag))
    : O.none()

// A read's payload as a shape: a scalar, or an object of scalars by its sorted keys. Anything nested has none.
const payloadShape = (payload: S.Json): O.Option<string> => {
  if (isScalar(payload)) return O.some("scalar")
  if (!isObject(payload)) return O.none()
  const entries = R.toEntries(payload)
  return A.every(entries, ([, value]) => isScalar(value))
    ? O.some(
        "object:" +
          A.join(
            A.sort(
              A.map(entries, ([key]) => key),
              Str.Order
            ),
            "\0"
          )
      )
    : O.none()
}

/**
 * The frame a live read socket sends for a page's frame: a listed read whose payload has the fields of the read its
 * address names and nothing nested, re-encoded from the decoded read so the page's own text is never sent.
 */
const liveReadFrame = (input: {
  readonly text: string
  readonly reads: ReadonlyArray<string>
  readonly named: LiveRead
}): O.Option<string> =>
  listedRead(input).pipe(
    O.filter((read) =>
      O.exists(payloadShape(read.payload), (shape) =>
        O.exists(payloadShape(input.named.payload), (named) => named === shape)
      )
    ),
    O.flatMap(liveReadJson.encodeOption)
  )

const decode = S.decodeOption(GraphqlFrame.FromJson, { onExcessProperty: "error" })
const isObject = S.is(S.JsonObject)
const maximumFrameLength = 128 * 1024
const uncertain = "Could not safely handle the GraphQL WebSocket."
// A local guard input to establish endpoint authority. The probe is never sent.
const endpointProbe = '{"type":"subscribe","id":"endpoint","payload":{"query":"{__typename}"}}'

const Phase = LiteralKit(["Opening", "WaitingForAck", "Ready"])
type Phase = typeof Phase.Type

interface CaptureSocketInput {
  readonly context: BrowserContext
  readonly target: Target
  readonly pace: SessionPace
  readonly journal?: RecordJournalShape | undefined
  readonly schema?: GraphQLSchema | undefined
  readonly onRefusal: Refusal
  readonly stop: (reason: string) => void
  // True once the session's stop has fired, from any refusal of either launch: nothing is sent after it.
  readonly isStopped?: (() => boolean) | undefined
}

const readFrame = (message: string | Buffer) =>
  P.isString(message) && message.length <= maximumFrameLength ? decode(message) : O.none()

const emptyControl = (frame: GraphqlFrame): boolean =>
  frame.id === undefined && (frame.payload == null || (isObject(frame.payload) && R.isEmptyRecord(frame.payload)))

const unsupportedEndpoint = ({
  parsed,
  protocol,
  others
}: {
  readonly parsed: URL | null
  readonly protocol: string | undefined
  readonly others: ReadonlyArray<string>
}) =>
  parsed === null ||
  Str.isNonEmpty(parsed.search) ||
  Str.isNonEmpty(parsed.hash) ||
  A.isReadonlyArrayNonEmpty(others) ||
  (protocol !== "graphql-transport-ws" && protocol !== "graphql-ws")

const readReply = (message: string | Buffer) => (P.isString(message) ? readFrame(message) : O.none())

const controlReply = (frame: GraphqlFrame): boolean =>
  frame.id === undefined && (frame.payload == null || isObject(frame.payload))

const keepAlive = ({ type, modern }: { readonly type: string; readonly modern: boolean }) =>
  modern ? type === "ping" || type === "pong" : type === "ka"

// The server's acknowledgement of the connection the browser opened.
const acknowledges = ({ frame, phase }: { readonly frame: GraphqlFrame; readonly phase: Phase }) =>
  controlReply(frame) && frame.type === "connection_ack" && Phase.is.WaitingForAck(phase)

// A keep-alive, or the legacy protocol's refusal of the connection before its acknowledgement.
const forwardedControl = ({
  frame,
  modern,
  phase
}: {
  readonly frame: GraphqlFrame
  readonly modern: boolean
  readonly phase: Phase
}) =>
  controlReply(frame) &&
  (keepAlive({ type: frame.type, modern }) ||
    (!modern && frame.type === "connection_error" && Phase.is.WaitingForAck(phase)))

const terminalReply = ({ frame, modern }: { readonly frame: GraphqlFrame; readonly modern: boolean }) => {
  // The protocol's own words, a plain string field rather than a union of this repository's.
  const { type, payload } = frame
  return (
    (type === "complete" && payload === undefined) ||
    (type === "error" && (modern ? A.isArray(payload) : isObject(payload)))
  )
}

const dataReply = ({ frame, modern }: { readonly frame: GraphqlFrame; readonly modern: boolean }) =>
  frame.type === (modern ? "next" : "data") && isObject(frame.payload)

const initFrame = ({ frame, phase }: { readonly frame: GraphqlFrame; readonly phase: Phase }) =>
  frame.type === "connection_init" && Phase.is.Opening(phase) && emptyControl(frame)

const pingFrame = ({ frame, modern }: { readonly frame: GraphqlFrame; readonly modern: boolean }) =>
  modern && (frame.type === "ping" || frame.type === "pong") && emptyControl(frame)

const terminateFrame = ({ frame, modern }: { readonly frame: GraphqlFrame; readonly modern: boolean }) =>
  !modern && frame.type === "connection_terminate" && emptyControl(frame)

const cancelFrame = ({ frame, modern }: { readonly frame: GraphqlFrame; readonly modern: boolean }) =>
  frame.type === (modern ? "complete" : "stop") && frame.payload === undefined

const unsupportedOperation = ({
  frame,
  modern,
  id,
  active
}: {
  readonly frame: GraphqlFrame
  readonly modern: boolean
  readonly id: string
  readonly active: MutableHashSet.MutableHashSet<string>
}) =>
  frame.type !== (modern ? "subscribe" : "start") ||
  !isObject(frame.payload) ||
  MutableHashSet.has(active, id) ||
  MutableHashSet.size(active) >= 128

const operationRefusal = (decision: Decision) =>
  Decision.guards.Refuse(decision) ? decision.reason : "GraphQL WebSocket operation was not released."

/**
 * Install the context-wide GraphQL WebSocket guard while the capture browser is offline and before navigation.
 *
 * **Details**
 *
 * The owner supplies the schema, the request budget shared with HTTP, and optionally the session journal.
 * A socket reserves budget for its upgrade and for each operation. Empty protocol controls and cancellation
 * have their own shape and ordering checks. Refusals use fixed labels. An uncertain handling failure invokes
 * the owner's stop callback and disables further sends. Closing the context cancels pending socket work.
 *
 * @category programs
 */
export const installCaptureSocket = Effect.fn("Map.installCaptureSocket")(function* (
  input: CaptureSocketInput
): Effect.fn.Return<void, string> {
  const { context, target, pace, journal, schema, onRefusal, stop } = input
  const services = yield* Effect.context<never>()
  const fork = Effect.runForkWith(services)
  const emptyRecords = RecordList.make({ target: target.id, entries: [] })
  const sockets = MutableHashSet.empty<() => void>()
  let stopped = false
  // This route's own stop, or the session's: either holds back every frame and upgrade after it.
  const halted = () => stopped || input.isStopped?.() === true

  const stopAll = () => {
    if (stopped) return
    stopped = true
    for (const close of A.fromIterable(sockets)) close()
    stop(uncertain)
  }

  const handle = Effect.fnUntraced(function* (page: WebSocketRoute): Effect.fn.Return<void> {
    const messages = yield* Queue.dropping<string>(32)
    const ended = Deferred.makeUnsafe<void>()
    const url = page.url()
    const parsed = URL.parse(url)
    const [protocol, ...others] = page.protocols()
    const modern = protocol === "graphql-transport-ws"
    const active = MutableHashSet.empty<string>()
    let phase: Phase = Phase.Enum.Opening
    let downstream: WebSocketRoute | undefined
    let closed = false

    const finish = () => {
      if (closed) return false
      closed = true
      MutableHashSet.remove(sockets, dispose)
      Deferred.doneUnsafe(ended, Effect.void)
      Queue.shutdownUnsafe(messages)
      return true
    }

    const closePage = (code: number) => Effect.tryPromise({ try: () => page.close({ code }), catch: () => uncertain })

    const close = (code: number) =>
      Effect.suspend(() => {
        if (!finish()) return Effect.void
        const server = downstream
        // Native browser sockets accept 1000 or application close codes from JavaScript.
        const closeServer =
          server === undefined
            ? Effect.void
            : Effect.tryPromise({ try: () => server.close({ code: 1000 }), catch: () => uncertain })
        return Effect.all([closeServer, closePage(code)], { concurrency: 2, discard: true })
      }).pipe(Effect.catch(() => Effect.sync(stopAll)))

    const dispose = () => {
      fork(close(1000))
    }

    const refuse: {
      (reason: string): (key: string) => Effect.Effect<void>
      (key: string, reason: string): Effect.Effect<void>
    } = dual(2, (key: string, reason: string) =>
      Effect.suspend(() =>
        closed ? Effect.void : close(1008).pipe(Effect.tap(() => Effect.sync(() => onRefusal({ key, reason, url }))))
      ).pipe(Effect.catchCause(() => Effect.sync(stopAll)))
    )

    const request: {
      (records: RecordList): (body: string) => Effect.Effect<Decision>
      (body: string, records: RecordList): Effect.Effect<Decision>
    } = dual(2, (body: string, records: RecordList) =>
      pace.request(url, (apiRequestsLastMinute) =>
        guard({
          target,
          records,
          schema,
          req: GuardRequest.make({
            url,
            method: "GET",
            headers: R.empty<string, string>(),
            body,
            socket: true,
            apiRequestsLastMinute
          })
        })
      )
    )

    // A judgement of the socket, or none once the socket has ended.
    const untilEnded = <E>(decision: Effect.Effect<Decision, E>): Effect.Effect<O.Option<Decision>, E> =>
      decision.pipe(Effect.asSome, Effect.raceFirst(Deferred.await(ended).pipe(Effect.as(O.none<Decision>()))))

    // The server's side of the socket, which closes the page's side when it closes.
    const openServer = (): WebSocketRoute => {
      const server = page.connectToServer()
      downstream = server
      server.onClose((code) => {
        if (finish()) fork(closePage(code ?? 1000).pipe(Effect.catch(() => Effect.sync(stopAll))))
      })
      return server
    }

    // A frame from the page waits in the socket's queue, unless it is no text, too long, or one too many.
    const queueFrame = (message: string | Buffer) => {
      if (closed || halted()) return
      if (!P.isString(message) || message.length > maximumFrameLength) {
        fork(refuse("socket-frame", "Unsupported WebSocket frame."))
        return
      }
      if (!Queue.offerUnsafe(messages, message)) fork(refuse("socket-frame", "Too many queued WebSocket frames."))
    }

    // Whether a judgement came while the socket is still open; a refused one refuses the socket with the reason.
    const passedWhileOpen = (input: {
      readonly decision: O.Option<Decision>
      readonly key: string
      readonly reason: string
    }): Effect.Effect<boolean> => {
      const { decision } = input
      if (closed || halted() || O.isNone(decision)) return Effect.succeed(false)
      return Decision.guards.Pass(decision.value)
        ? Effect.succeed(true)
        : refuse(input.key, input.reason).pipe(Effect.as(false))
    }

    // Take each queued frame of the page in turn until the socket ends; a failure stops the whole session.
    const drain = (send: (message: string) => Effect.Effect<void, string>) =>
      fork(
        Queue.take(messages).pipe(
          Effect.flatMap(send),
          Effect.forever,
          Effect.catchCause(() =>
            Effect.sync(() => {
              if (!closed) stopAll()
            })
          )
        )
      )

    // A socket the target lists as a live read carries the server's replies to the read its address names, and no
    // frame from the page but one of the listed reads: nothing is written.
    const serveLiveRead = Effect.fnUntraced(function* (input: {
      readonly address: URL
      readonly reads: ReadonlyArray<string>
    }): Effect.fn.Return<void> {
      const { address, reads } = input
      const named = listedRead({ text: address.searchParams.get(liveReadParam), reads })
      if (O.isNone(named)) return yield* refuse("socket-read", "The socket's live read is not one the target lists.")
      // The upgrade is the read's GET, judged and paced as one.
      const href = Str.replace(/^ws/, "http")(address.href)
      const opened = yield* pace
        .request(href, (apiRequestsLastMinute) =>
          guard({
            target,
            records: emptyRecords,
            schema,
            req: GuardRequest.make({
              url: href,
              method: "GET",
              headers: R.empty<string, string>(),
              socket: false,
              apiRequestsLastMinute
            })
          })
        )
        .pipe(untilEnded)
      const passed = yield* passedWhileOpen({
        decision: opened,
        key: "socket-read",
        reason: "The live read is outside the capture policy."
      })
      if (!passed) return
      const server = openServer()
      server.onMessage((message) => {
        if (closed || halted()) return
        if (!P.isString(message) || message.length > maximumFrameLength)
          fork(refuse("socket-reply", "Unsupported live read reply."))
        else page.send(message)
      })
      drain((message) =>
        O.match(liveReadFrame({ text: message, reads, named: named.value }), {
          onNone: () =>
            refuse(
              "socket-frame",
              "A frame on a live read socket must be one of its listed reads, with its address's payload fields."
            ),
          onSome: (canonical) => Effect.sync(() => server.send(canonical))
        })
      )
    })

    // Any other socket is a GraphQL WebSocket: its upgrade is judged as the endpoint's probe, its control frames
    // follow the protocol's phases, and each operation is judged before the server sees it.
    const serveGraphql = Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      if (unsupportedEndpoint({ parsed, protocol, others })) {
        return yield* refuse("socket-upgrade", "Unsupported GraphQL WebSocket endpoint or protocol.")
      }
      const admitted = yield* request(endpointProbe, emptyRecords).pipe(untilEnded)
      const passed = yield* passedWhileOpen({
        decision: admitted,
        key: "socket-upgrade",
        reason: "GraphQL WebSocket endpoint is outside the capture policy."
      })
      if (!passed) return

      const server = openServer()
      // Forward a reply to an operation the browser started; false when the reply is no such thing.
      const operationReply = ({
        frame,
        message
      }: {
        readonly frame: GraphqlFrame
        readonly message: string | Buffer
      }): boolean => {
        const id = frame.id
        if (!Phase.is.Ready(phase) || id === undefined) return false
        const terminal = terminalReply({ frame, modern })
        if (!terminal && !dataReply({ frame, modern })) return false
        if (!MutableHashSet.has(active, id)) return true
        if (terminal) MutableHashSet.remove(active, id)
        page.send(message)
        return true
      }
      const receive = (message: string | Buffer) => {
        if (closed || halted()) return
        const decoded = readReply(message)
        if (O.isNone(decoded)) {
          fork(refuse("socket-reply", "Unsupported GraphQL WebSocket reply."))
          return
        }
        const frame = decoded.value
        if (acknowledges({ frame, phase })) {
          phase = Phase.Enum.Ready
          page.send(message)
          return
        }
        if (forwardedControl({ frame, modern, phase })) {
          page.send(message)
          return
        }
        if (operationReply({ frame, message })) return
        fork(refuse("socket-reply", "Unsupported GraphQL WebSocket reply."))
      }
      server.onMessage((message) => {
        if (Result.isFailure(Result.try(() => receive(message)))) stopAll()
      })

      // Forward a protocol control frame; false when the frame is no control the phase allows.
      const sendControl = Effect.fnUntraced(function* ({
        frame,
        body
      }: {
        readonly frame: GraphqlFrame
        readonly body: string
      }): Effect.fn.Return<boolean> {
        if (initFrame({ frame, phase })) {
          phase = Phase.Enum.WaitingForAck
          server.send(body)
          return true
        }
        if (pingFrame({ frame, modern })) {
          server.send(body)
          return true
        }
        if (!terminateFrame({ frame, modern })) return false
        server.send(body)
        yield* close(1000)
        return true
      })

      const admit = Effect.fnUntraced(function* ({
        id,
        body
      }: {
        readonly id: string
        readonly body: string
      }): Effect.fn.Return<void, string> {
        const current =
          journal === undefined ? Effect.succeed(emptyRecords) : journal.read.pipe(Effect.mapError(() => uncertain))
        const decision = yield* current.pipe(
          Effect.flatMap((records) => request(body, records)),
          untilEnded
        )
        const passed = yield* passedWhileOpen({
          decision,
          key: "socket-operation",
          reason: O.match(decision, { onNone: () => "", onSome: operationRefusal })
        })
        if (!passed) return
        MutableHashSet.add(active, id)
        server.send(body)
      })

      const sendOperation = Effect.fnUntraced(function* ({
        frame,
        body
      }: {
        readonly frame: GraphqlFrame
        readonly body: string
      }): Effect.fn.Return<void, string> {
        const id = frame.id
        if (!Phase.is.Ready(phase) || id === undefined)
          return yield* refuse("socket-frame", "The GraphQL WebSocket is not ready for this message.")
        if (cancelFrame({ frame, modern })) {
          if (MutableHashSet.has(active, id)) {
            MutableHashSet.remove(active, id)
            server.send(body)
          }
          return
        }
        if (unsupportedOperation({ frame, modern, id, active }))
          return yield* refuse("socket-operation", "Unsupported GraphQL WebSocket operation.")
        return yield* admit({ id, body })
      })

      const send = Effect.fnUntraced(function* (message: string): Effect.fn.Return<void, string> {
        if (closed || halted()) return
        const decoded = decode(message)
        if (O.isNone(decoded)) return yield* refuse("socket-frame", "Invalid GraphQL WebSocket message.")
        const frame = decoded.value
        const encoded = GraphqlFrame.FromJson.encodeResult(frame)
        if (Result.isFailure(encoded)) return yield* Effect.fail(uncertain)
        const body = encoded.success
        if (yield* sendControl({ frame, body })) return
        return yield* sendOperation({ frame, body })
      })

      drain(send)
    })

    if (halted()) return yield* close(1000)
    MutableHashSet.add(sockets, dispose)
    page.onClose(dispose)
    page.onMessage(queueFrame)

    // A socket on one of the target's hosts may be one the target ignores, which is refused without counting toward
    // the stop, or one of its live reads.
    const own = O.filter(O.fromNullOr(parsed), (address) => A.contains(target.hosts, address.host))
    if (O.exists(own, (address) => A.contains(target.capture.ignoredSockets ?? [], address.pathname)))
      return yield* refuse(ignoredSocket, "Ignored WebSocket refused.")
    const readSocket = O.flatMap(own, (address) =>
      O.map(
        A.findFirst(target.capture.readSockets ?? [], (entry) => entry.path === address.pathname),
        (entry) => ({ address, reads: entry.reads })
      )
    )
    if (O.isSome(readSocket)) return yield* serveLiveRead(readSocket.value)
    return yield* serveGraphql()
  })

  // Capture answers every page request from Node, so a page of a loopback or private target has no address of its own
  // and Chrome's local network checks would block the socket it opens to its own host. Only the target's hosts get
  // the permission; every socket still meets this route. Chrome grants it to a secure origin only, so an `http://`
  // origin on a host that is not loopback is refused, and a page there could not be given it anyway: that refusal is
  // let go, a refusal for an `https://` origin is not.
  yield* Effect.forEach(
    A.flatMap(target.hosts, (host) => A.map(["http://", "https://"], (scheme) => scheme + host)),
    (origin) => {
      const grant = Effect.tryPromise({
        try: () => context.grantPermissions(["local-network-access"], { origin }),
        catch: () => "Could not let the target's pages reach their own host's sockets."
      })
      return Str.startsWith(origin, "https://")
        ? grant
        : Effect.ignore(grant, { log: "Debug", message: "An insecure origin cannot be given local network access" })
    },
    { discard: true, concurrency: "unbounded" }
  )
  yield* routeWebSockets({
    context,
    failure: "Could not install the capture WebSocket guard.",
    handle: (page) => handle(page).pipe(Effect.catchCause(() => Effect.sync(stopAll)))
  })
  context.once("close", () => {
    stopped = true
    for (const close of A.fromIterable(sockets)) close()
  })
})
