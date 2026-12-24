/**
 * Persist stream events from the Chromium targets attached during the recording phase.
 * @packageDocumentation
 */

import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Fiber from "effect/Fiber"
import * as FileSystem from "effect/FileSystem"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import type * as PlatformError from "effect/PlatformError"
import * as Queue from "effect/Queue"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"

import type { BrowserContext, CDPSession, Frame, Page } from "playwright-core"

import { withStatics } from "@beep/schema/SchemaUtils"

import { harUrlFilter } from "./Har.rules.ts"
import { observeOwnerSockets } from "./OwnerSocket.task.ts"
import type { StreamKind } from "./Scrub.schema.ts"
import type { Target } from "./Target.schema.ts"

const StreamLineFromJson = S.fromJsonString(S.JsonObject).pipe(
  withStatics((codec) => ({ encodeResult: S.encodeResult(codec) }))
)

/** Connect the recorder to one page or isolated frame before its request is released.
 * @category models
 */
export type AttachStreamTarget = (target: Page | Frame) => Effect.Effect<void, string>

// The resource type Chrome DevTools Protocol gives an event-source response.
const isEventSourceResource = S.is(S.Literal("EventSource"))

interface Listener {
  readonly source: number
  readonly filter: RegExp
  readonly emit: (row: S.JsonObject) => void
}

interface FrameEvent {
  readonly kind: StreamKind
  readonly requestId: string
  readonly response: { readonly opcode: number; readonly payloadData: string }
}

// Request IDs are local to a CDP session. Each listener remembers only admitted endpoints.
const observe: {
  (listener: Listener): (session: CDPSession) => void
  (session: CDPSession, listener: Listener): void
} = dual(2, (session: CDPSession, listener: Listener): void => {
  const { source, filter, emit } = listener
  const urls = MutableHashMap.empty<string, string>()
  const remember = (endpoint: { readonly id: string; readonly url: string }) => {
    if (filter.test(endpoint.url)) MutableHashMap.set(urls, endpoint.id, endpoint.url)
    else MutableHashMap.remove(urls, endpoint.id)
  }
  session.on("Network.responseReceived", ({ type, requestId, response }) => {
    if (isEventSourceResource(type)) remember({ id: requestId, url: response.url })
  })
  session.on("Network.webSocketCreated", ({ requestId, url }) => remember({ id: requestId, url }))
  session.on("Network.eventSourceMessageReceived", ({ requestId, eventName, eventId, data }) => {
    const url = MutableHashMap.get(urls, requestId)
    if (O.isSome(url))
      emit({
        source,
        requestId,
        url: url.value,
        timestamp: performance.now() / 1000,
        kind: "EventSource",
        eventName,
        eventId,
        data
      })
  })
  const frame = (event: FrameEvent) => {
    const { kind, requestId, response } = event
    const url = MutableHashMap.get(urls, requestId)
    if (O.isSome(url))
      emit({
        source,
        requestId,
        url: url.value,
        timestamp: performance.now() / 1000,
        kind,
        opcode: response.opcode,
        data: response.payloadData
      })
  }
  session.on("Network.webSocketFrameSent", ({ requestId, response }) =>
    frame({ kind: "SocketSent", requestId, response })
  )
  session.on("Network.webSocketFrameReceived", ({ requestId, response }) =>
    frame({ kind: "SocketReceived", requestId, response })
  )
  session.on("Network.webSocketClosed", ({ requestId }) => MutableHashMap.remove(urls, requestId))
  session.on("Network.loadingFinished", ({ requestId }) => MutableHashMap.remove(urls, requestId))
  session.on("Network.loadingFailed", ({ requestId }) => MutableHashMap.remove(urls, requestId))
})

/** Record only after sign-in. The route owner attaches each page or isolated frame before releasing its stream read.
 * @category programs
 */
export const writeStreams = Effect.fn("Map.writeStreams")(function* <E, R>(input: {
  readonly context: BrowserContext
  readonly target: Target
  readonly pending: string
  readonly during: (attach: AttachStreamTarget) => Effect.Effect<void, E, R>
}): Effect.fn.Return<void, E | string | PlatformError.PlatformError, R | FileSystem.FileSystem> {
  const filter = harUrlFilter(input.target)
  if (O.isNone(filter)) return yield* Effect.fail("Choose recording hosts before starting the stream recorder.")
  const fs = yield* FileSystem.FileSystem
  yield* Effect.scoped(
    Effect.gen(function* () {
      const file = yield* fs.open(input.pending, { flag: "wx", mode: 0o600 })
      const rows = yield* Queue.bounded<string, Cause.Done | string>(1024)
      const writer = yield* Stream.fromQueue(rows).pipe(
        Stream.encodeText,
        Stream.runForEach((bytes) => file.writeAll(bytes)),
        Effect.forkScoped
      )
      let source = 0
      let active = true
      const emit = (row: S.JsonObject) => {
        if (!active) return
        const encoded = StreamLineFromJson.encodeResult(row)
        if (Result.isFailure(encoded) || !Queue.offerUnsafe(rows, encoded.success + "\n"))
          Queue.failCauseUnsafe(rows, Cause.fail("Stream evidence could not be retained in full."))
      }
      yield* observeOwnerSockets({
        context: input.context,
        emit: (line) => {
          if (filter.value.test(line.url)) emit(Struct.assign(line, { source: 0 }))
        }
      })
      yield* Effect.scoped(
        Effect.gen(function* () {
          const scope = yield* Effect.scope
          let accepting = true
          const open = MutableHashSet.empty<CDPSession>()
          const sessions = new WeakMap<Page | Frame, Effect.Effect<void, string>>()
          const listen = Effect.fn("Map.attachStreamListener")(function* (
            target: Page | Frame
          ): Effect.fn.Return<void, string, Scope.Scope> {
            if (!active) return yield* Effect.fail("The stream recorder is closed.")
            const session = yield* Effect.acquireRelease(
              Effect.tryPromise({
                try: () => input.context.newCDPSession(target),
                catch: () => "Could not attach the stream listener."
              }),
              (attached) =>
                Effect.tryPromise({
                  try: () => attached.detach(),
                  catch: () => "Stream listener already closed."
                }).pipe(Effect.ignore({ log: "Debug", message: "The stream listener was already closed" }))
            )
            // A Playwright session is a class instance, which Effect would hash and compare field by field.
            MutableHashSet.add(open, Eq.byReferenceUnsafe(session))
            session.on("close", () => MutableHashSet.remove(open, session))
            observe(session, { source: ++source, filter: filter.value, emit })
            yield* Effect.tryPromise({
              try: () => session.send("Network.enable"),
              catch: () => "Could not enable the stream listener."
            })
          }, Scope.provide(scope))
          const attach = Effect.fn("Map.attachStreamTarget")(function* (
            target: Page | Frame
          ): Effect.fn.Return<void, string> {
            if (!accepting) return yield* Effect.fail("The stream recorder is closed.")
            const candidate = yield* Effect.cached(listen(target))
            const listener = sessions.get(target) ?? candidate
            sessions.set(target, listener)
            yield* listener.pipe(Effect.tapError((error) => Queue.fail(rows, error)))
          })
          yield* input.during(attach).pipe(
            Effect.raceFirst(Fiber.join(writer).pipe(Effect.andThen(Effect.never))),
            Effect.ensuring(
              Effect.sync(() => {
                accepting = false
              })
            )
          )
          // Wait for each attached target to acknowledge the recording boundary before draining its rows.
          yield* Effect.forEach(
            open,
            (session) =>
              Effect.tryPromise({
                try: () => session.send("Network.disable", undefined, { timeout: 5000 }),
                catch: () => "Could not finish the stream recording."
              }).pipe(
                Effect.catchIf(
                  () => !MutableHashSet.has(open, session),
                  () => Effect.void
                )
              ),
            { concurrency: 1, discard: true }
          )
        }).pipe(
          Effect.ensuring(
            Effect.sync(() => {
              active = false
            })
          )
        )
      )
      yield* Queue.end(rows)
      yield* Fiber.join(writer)
      yield* file.sync
    })
  )
})
