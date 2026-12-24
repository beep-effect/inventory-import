/**
 * Loopback CDP discovery and one driver socket at a time. The browser itself has no debugging port.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Queue from "effect/Queue"
import * as Result from "effect/Result"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as HttpServer from "effect/http/HttpServer"
import * as HttpServerRequest from "effect/http/HttpServerRequest"
import * as HttpServerResponse from "effect/http/HttpServerResponse"
import * as Socket from "effect/socket/Socket"

import type { BrowserContext } from "playwright-core"

import { JsonValue } from "@beep/schema/Wire"

import { DriverCommand } from "./DriverCommand.schema.ts"
import { DriverEndpoint } from "./DriverEndpoint.schema.ts"
import { driverPipe } from "./DriverPipe.task.ts"
import type { DriverRelayShape } from "./DriverRelay.service.ts"
import { DriverRelay } from "./DriverRelay.service.ts"

const failure = "The capture stopped because the driver relay failed."
const overflow = "The capture stopped because the driver reply queue overflowed."

interface Connection {
  readonly context: BrowserContext
  readonly stop: Deferred.Deferred<never, string>
}

const exchange = Effect.fnUntraced(function* (
  input: Connection & {
    readonly socket: Socket.Socket
  }
): Effect.fn.Return<void, string | Socket.SocketError, Scope.Scope> {
  const refuse = (reason = failure) => {
    Deferred.doneUnsafe(input.stop, Effect.fail(reason))
  }
  // Clips and screenshots can be large. Bound both the event count and the queued UTF-16 storage.
  const replies = yield* Queue.bounded<string>(8192)
  let units = 0
  const emit = (message: S.JsonObject) => {
    const encoded = JsonValue.FromJson.encodeResult(message)
    if (Result.isFailure(encoded)) return refuse()
    units += encoded.success.length
    if (units > 32 * 1024 * 1024 || !Queue.offerUnsafe(replies, encoded.success)) refuse(overflow)
  }
  const forward = yield* driverPipe({ context: input.context, emit, refuse })
  const read = yield* Socket.readerString(input.socket)
  const writer = yield* input.socket.writer
  const write = Queue.take(replies).pipe(
    Effect.flatMap((text) => {
      units -= text.length
      return writer.write(text)
    }),
    Effect.forever
  )
  // CDP permits concurrent requests. A navigation may need its new frame resumed before it can answer.
  const receive = (text: string) => {
    const command = DriverCommand.FromJson.decodeOption(text)
    if (Deferred.isDoneUnsafe(input.stop)) return Effect.void
    if (O.isNone(command)) {
      const name = DriverCommand.nameOnly(text)
      return Effect.sync(() =>
        refuse(
          O.isSome(name)
            ? "The capture stopped because the driver sent an unsupported command " + name.value.method
            : "The capture stopped because the driver sent a malformed command."
        )
      )
    }
    return forward(command.value).pipe(Effect.forkScoped({ startImmediately: true }), Effect.asVoid)
  }
  return yield* read.pipe(
    Effect.flatMap((batch) => Effect.forEach(batch, receive, { discard: true, concurrency: 1 })),
    Effect.forever,
    Effect.raceFirst(write),
    Effect.raceFirst(Deferred.await(input.stop))
  )
})

const localDiscovery = (input: {
  readonly request: HttpServerRequest.HttpServerRequest
  readonly endpoint: DriverEndpoint
}) =>
  input.request.method === "GET" &&
  input.request.headers.host === input.endpoint.cdpUrl.host &&
  input.request.headers.origin === undefined

const route = (input: Connection & { readonly endpoint: DriverEndpoint }) => {
  let busy = false
  const missing = HttpServerResponse.empty({ status: 404 })
  return HttpServerRequest.HttpServerRequest.use((request) => {
    if (!localDiscovery({ request, endpoint: input.endpoint })) return Effect.succeed(missing)
    if (A.contains(["/json/version", "/json/version/"], request.url)) {
      return HttpServerResponse.json({ webSocketDebuggerUrl: input.endpoint.webSocketUrl.href }).pipe(
        Effect.orElseSucceed(() => missing)
      )
    }
    if (request.url !== input.endpoint.webSocketUrl.pathname || busy || Deferred.isDoneUnsafe(input.stop)) {
      return Effect.succeed(missing)
    }
    busy = true
    return request.upgrade.pipe(
      Effect.flatMap((socket) => exchange({ context: input.context, stop: input.stop, socket }).pipe(Effect.scoped)),
      Effect.catchIf(Socket.isSocketError, () => Effect.void),
      Effect.tapError(() => Deferred.fail(input.stop, failure)),
      Effect.as(HttpServerResponse.empty()),
      Effect.ensuring(
        Effect.sync(() => {
          busy = false
        })
      )
    )
  })
}

/**
 * Serve the driver's discovery document and socket on a dedicated loopback HTTP server.
 *
 * @category layers
 */
export const DriverRelayLive = Layer.effect(
  DriverRelay,
  Effect.gen(function* () {
    const server = yield* HttpServer.HttpServer
    const origin = new URL(HttpServer.formatAddress(server.address))
    const open: DriverRelayShape["open"] = Effect.fn("DriverRelay.open")(function* (
      context: BrowserContext
    ): Effect.fn.Return<
      { readonly endpoint: DriverEndpoint; readonly refused: Effect.Effect<never, string> },
      string,
      Scope.Scope
    > {
      if (origin.hostname !== "127.0.0.1") return yield* Effect.fail("The driver requires a loopback server.")
      const stop = yield* Deferred.make<never, string>()
      const endpoint = DriverEndpoint.make({
        cdpUrl: origin,
        webSocketUrl: new URL("ws://" + origin.host + "/devtools/browser/mapping")
      })
      yield* server.serve(route({ context, endpoint, stop }).pipe(Effect.interruptible))
      return { endpoint, refused: Deferred.await(stop) }
    })
    return DriverRelay.of({ open })
  })
)
