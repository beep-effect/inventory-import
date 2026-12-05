/**
 * Guard browser WebSocket connections and messages before they reach a GraphQL server.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Queue from "effect/Queue"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { GraphQLSchema } from "graphql"
import type { BrowserContext, WebSocketRoute } from "playwright-core"

import { Decision } from "./Guard.rules.ts"
import { GuardRequest } from "./Guard.schema.ts"
import type { RecordJournalShape } from "./RecordJournal.service.ts"
import { guard } from "./RequestGuard.rules.ts"
import type { SessionPace } from "./SessionPace.task.ts"
import { RecordList, type Target } from "./Target.schema.ts"

const frameJson = S.fromJsonString(
  S.Struct({
    type: S.String,
    id: S.optionalKey(S.NonEmptyString.check(S.isMaxLength(128))),
    payload: S.optionalKey(S.Json)
  })
)
const decode = S.decodeOption(frameJson, { onExcessProperty: "error" })
const encode = S.encodeResult(frameJson)
const isObject = S.is(S.JsonObject)
const maximumFrameLength = 128 * 1024
const uncertain = "Could not safely handle the GraphQL WebSocket."
// A local guard input to establish endpoint authority. The probe is never sent.
const endpointProbe = '{"type":"subscribe","id":"endpoint","payload":{"query":"{__typename}"}}'

type Frame = typeof frameJson.Type
type Phase = "Opening" | "WaitingForAck" | "Ready"

interface CaptureSocketInput {
  readonly context: BrowserContext
  readonly target: Target
  readonly pace: SessionPace
  readonly journal?: RecordJournalShape | undefined
  readonly schema?: GraphQLSchema | undefined
  readonly onRefusal: (key: string, reason: string) => void
  readonly stop: (reason: string) => void
}

const readFrame = (message: string | Buffer) =>
  P.isString(message) && message.length <= maximumFrameLength ? decode(message) : O.none()

const emptyControl = (frame: Frame): boolean =>
  frame.id === undefined && (frame.payload == null || (isObject(frame.payload) && R.isEmptyRecord(frame.payload)))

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
  const run = Effect.runPromiseWith(services)
  const fork = Effect.runForkWith(services)
  const emptyRecords = RecordList.make({ target: target.id, entries: [] })
  const sockets = new Set<() => void>()
  let stopped = false

  const stopAll = () => {
    if (stopped) return
    stopped = true
    for (const close of sockets) close()
    stop(uncertain)
  }

  const handle = Effect.fnUntraced(function* (page: WebSocketRoute): Effect.fn.Return<void> {
    const messages = yield* Queue.dropping<string>(32)
    const ended = Deferred.makeUnsafe<void>()
    const url = page.url()
    const parsed = URL.parse(url)
    const [protocol, ...others] = page.protocols()
    const modern = protocol === "graphql-transport-ws"
    const active = new Set<string>()
    let phase: Phase = "Opening"
    let downstream: WebSocketRoute | undefined
    let closed = false

    const finish = () => {
      if (closed) return false
      closed = true
      sockets.delete(dispose)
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

    const refuse = (key: string, reason: string) =>
      Effect.suspend(() =>
        closed ? Effect.void : close(1008).pipe(Effect.tap(() => Effect.sync(() => onRefusal(key, reason))))
      ).pipe(Effect.catchCause(() => Effect.sync(stopAll)))

    const request = (body: string, records: RecordList) =>
      pace.request(url, (apiRequestsLastMinute) =>
        guard({
          target,
          records,
          schema,
          req: GuardRequest.make({ url, method: "GET", headers: {}, body, socket: true, apiRequestsLastMinute })
        })
      )

    if (stopped) return yield* close(1000)
    sockets.add(dispose)
    page.onClose(dispose)
    page.onMessage((message) => {
      if (closed || stopped) return
      if (!P.isString(message) || message.length > maximumFrameLength) {
        fork(refuse("socket-frame", "Unsupported WebSocket frame."))
        return
      }
      if (!Queue.offerUnsafe(messages, message)) fork(refuse("socket-frame", "Too many queued WebSocket frames."))
    })

    if (
      parsed === null ||
      Str.isNonEmpty(parsed.search) ||
      Str.isNonEmpty(parsed.hash) ||
      A.isReadonlyArrayNonEmpty(others) ||
      (!modern && protocol !== "graphql-ws")
    ) {
      return yield* refuse("socket-upgrade", "Unsupported GraphQL WebSocket endpoint or protocol.")
    }
    const admitted = yield* request(endpointProbe, emptyRecords).pipe(
      Effect.asSome,
      Effect.raceFirst(Deferred.await(ended).pipe(Effect.as(O.none<Decision>())))
    )
    if (closed || stopped || O.isNone(admitted)) return
    if (!Decision.guards.Pass(admitted.value))
      return yield* refuse("socket-upgrade", "GraphQL WebSocket endpoint is outside the capture policy.")

    const server = page.connectToServer()
    downstream = server
    server.onClose((code) => {
      if (finish()) fork(closePage(code ?? 1000).pipe(Effect.catch(() => Effect.sync(stopAll))))
    })
    const receive = (message: string | Buffer) => {
      if (closed || stopped) return
      const decoded = readFrame(message)
      if (O.isNone(decoded) || !P.isString(message)) {
        fork(refuse("socket-reply", "Unsupported GraphQL WebSocket reply."))
        return
      }
      const { id, type, payload } = decoded.value
      const control = id === undefined && (payload == null || isObject(payload))
      if (control && type === "connection_ack" && phase === "WaitingForAck") {
        phase = "Ready"
        page.send(message)
        return
      }
      if (control && (modern ? type === "ping" || type === "pong" : type === "ka")) {
        page.send(message)
        return
      }
      if (!modern && control && type === "connection_error" && phase === "WaitingForAck") {
        page.send(message)
        return
      }
      if (phase === "Ready" && id !== undefined) {
        const terminal =
          type === "complete"
            ? payload === undefined
            : type === "error" && (modern ? A.isArray(payload) : isObject(payload))
        const data = type === (modern ? "next" : "data") && isObject(payload)
        if (terminal || data) {
          if (!active.has(id)) return
          if (terminal) active.delete(id)
          page.send(message)
          return
        }
      }
      fork(refuse("socket-reply", "Unsupported GraphQL WebSocket reply."))
    }
    server.onMessage((message) => {
      if (Result.isFailure(Result.try(() => receive(message)))) stopAll()
    })

    const send = Effect.fnUntraced(function* (message: string): Effect.fn.Return<void, string> {
      if (closed || stopped) return
      const decoded = decode(message)
      if (O.isNone(decoded)) return yield* refuse("socket-frame", "Invalid GraphQL WebSocket message.")
      const frame = decoded.value
      const { id, type, payload } = frame
      const encoded = encode(frame)
      if (Result.isFailure(encoded)) return yield* Effect.fail(uncertain)
      const body = encoded.success

      if (type === "connection_init" && phase === "Opening" && emptyControl(frame)) {
        phase = "WaitingForAck"
        server.send(body)
        return
      }
      if (modern && (type === "ping" || type === "pong") && emptyControl(frame)) {
        server.send(body)
        return
      }
      if (!modern && type === "connection_terminate" && emptyControl(frame)) {
        server.send(body)
        return yield* close(1000)
      }
      if (phase !== "Ready" || id === undefined)
        return yield* refuse("socket-frame", "The GraphQL WebSocket is not ready for this message.")
      if (type === (modern ? "complete" : "stop") && payload === undefined) {
        if (active.delete(id)) server.send(body)
        return
      }
      if (type !== (modern ? "subscribe" : "start") || !isObject(payload) || active.has(id) || active.size >= 128)
        return yield* refuse("socket-operation", "Unsupported GraphQL WebSocket operation.")
      const current =
        journal === undefined ? Effect.succeed(emptyRecords) : journal.read.pipe(Effect.mapError(() => uncertain))
      const decision = yield* current.pipe(
        Effect.flatMap((records) => request(body, records)),
        Effect.asSome,
        Effect.raceFirst(Deferred.await(ended).pipe(Effect.as(O.none<Decision>())))
      )
      if (closed || stopped || O.isNone(decision)) return
      if (!Decision.guards.Pass(decision.value))
        return yield* refuse(
          "socket-operation",
          Decision.guards.Refuse(decision.value)
            ? decision.value.reason
            : "GraphQL WebSocket operation was not released."
        )
      active.add(id)
      server.send(body)
    })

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
  })

  yield* Effect.tryPromise({
    try: () =>
      context.routeWebSocket("**/*", (page) => run(handle(page).pipe(Effect.catchCause(() => Effect.sync(stopAll))))),
    catch: () => "Could not install the capture WebSocket guard."
  })
  context.once("close", () => {
    stopped = true
    for (const close of sockets) close()
  })
})
