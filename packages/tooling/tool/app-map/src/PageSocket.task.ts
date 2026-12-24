/**
 * Bridge document events to the owner. Each id belongs to exactly one frame in one browser context.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Semaphore from "effect/Semaphore"

import type { BrowserContext, Frame, Page } from "playwright-core"

import { JsonValue } from "@beep/schema/Wire"

import { peerConstructors, refuseConstructors } from "./BrowserGuard.task.ts"
import { PageSocketRequest } from "./PageSocket.schema.ts"
import type { PageSocket, PageSocketsShape, SocketPeer } from "./PageSocket.service.ts"
import { PageSockets } from "./PageSocket.service.ts"
import { socketScript } from "./internal/socketScript.ts"

const script =
  socketScript +
  ";\n" +
  refuseConstructors({
    names: ["WebSocketStream", "WebTransport"],
    message: "Sockets are refused under the mapping guard"
  }) +
  "\n" +
  refuseConstructors({ names: peerConstructors, message: "Peer connections are refused under the mapping guard" })

const decode = S.decodeUnknownOption(PageSocketRequest)
type Handler = Parameters<PageSocketsShape["install"]>[0]["handle"]
const installed = new WeakMap<BrowserContext, { handle: Handler }>()
const failure = "Could not install the document socket guard."

interface Entry {
  readonly page: PageSocket
  readonly receive: (command: PageSocketRequest) => void
  readonly dispose: () => void
}

const entry = (input: {
  readonly frame: Frame
  readonly request: Extract<PageSocketRequest, { _tag: "Open" }>
  readonly remove: () => void
  readonly fork: (effect: Effect.Effect<void>) => void
}): Entry => {
  const { frame, request, remove, fork } = input
  const { id, url, protocols } = request
  let live = true
  let onMessage: Parameters<SocketPeer["onMessage"]>[0] = () => undefined
  let onClose: Parameters<SocketPeer["onClose"]>[0] = () => undefined
  const dispose = () => {
    if (!live) return
    live = false
    remove()
    onClose(1000, "")
  }
  const delivery = Semaphore.makeUnsafe(1)
  const notify = (event: S.JsonObject) => {
    const encoded = JsonValue.FromJson.encodeResult({ id, event })
    if (Result.isFailure(encoded)) return dispose()
    const source = "globalThis.__mapSocketEvent(" + encoded.success + ")"
    fork(
      Effect.tryPromise({ try: () => frame.evaluate(source), catch: () => failure }).pipe(
        delivery.withPermits(1),
        Effect.asVoid,
        Effect.catch(() => Effect.sync(dispose))
      )
    )
  }
  const ended: PageSocket["ended"] = (event) => {
    if (!live) return
    live = false
    remove()
    notify({ type: "close", code: event.code, reason: event.reason, clean: event.clean })
  }
  const receive = (command: PageSocketRequest) => {
    if (!live) return
    return PageSocketRequest.match(command, {
      Text: ({ data }) => onMessage(data),
      Binary: () => onMessage(Buffer.alloc(0)),
      Close: ({ code, reason }) => onClose(code, reason),
      Open: dispose
    })
  }
  const page: PageSocket = {
    frame,
    id,
    url,
    protocols,
    ended,
    active: () => live && !frame.isDetached() && !frame.page().isClosed(),
    opened: (details) => notify({ type: "open", protocol: details.protocol, extensions: details.extensions }),
    failed: () => notify({ type: "error" }),
    send: (data) =>
      notify(
        P.isString(data) ? { type: "message", data } : { type: "message", binary: true, data: data.toString("base64") }
      ),
    close: (code, reason = "") => Effect.sync(() => ended({ code, reason, clean: true })),
    onMessage: (listener) => {
      onMessage = listener
    },
    onClose: (listener) => {
      onClose = listener
    }
  }
  return { page, receive, dispose }
}

const binding = (input: {
  readonly context: BrowserContext
  readonly policy: { handle: Handler }
  readonly fork: (effect: Effect.Effect<void>) => void
}) => {
  const entries = MutableHashMap.empty<string, Entry>()
  const dispose = (matches: (frame: Frame) => boolean) => {
    for (const item of entries.pipe(MutableHashMap.values, A.fromIterable)) {
      if (matches(item.page.frame)) item.dispose()
    }
  }
  const watch = (page: Page) => {
    page.on("framedetached", (frame) => dispose((owner) => owner === frame))
    page.on("framenavigated", (frame) => dispose((owner) => owner === frame))
    page.once("close", () => dispose((owner) => owner.page() === page))
  }
  input.context.on("page", watch)
  for (const page of input.context.pages()) watch(page)
  input.context.once("close", () => dispose(() => true))
  return ({ frame }: { readonly frame: Frame }, value: unknown) => {
    const decoded = decode(value)
    if (O.isNone(decoded)) return false
    const request = decoded.value
    const current = MutableHashMap.get(entries, request.id)
    if (O.isSome(current)) {
      if (current.value.page.frame !== frame) return false
      current.value.receive(request)
      return true
    }
    if (!PageSocketRequest.guards.Open(request)) return false
    const item = entry({ frame, request, remove: () => MutableHashMap.remove(entries, request.id), fork: input.fork })
    MutableHashMap.set(entries, request.id, item)
    input.fork(input.policy.handle(item.page))
    return true
  }
}

const install: PageSocketsShape["install"] = Effect.fn("PageSockets.install")(function* ({
  context,
  handle
}: Parameters<PageSocketsShape["install"]>[0]): Effect.fn.Return<void, string> {
  const existing = installed.get(context)
  if (existing !== undefined) {
    existing.handle = handle
    return
  }
  const policy = { handle }
  const services = yield* Effect.context<never>()
  const receive = binding({ context, policy, fork: Effect.runForkWith(services) })
  yield* Effect.tryPromise({
    try: () => context.exposeBinding("__mapSocketRequest", receive),
    catch: () => failure
  })
  yield* Effect.tryPromise({ try: () => context.addInitScript(script), catch: () => failure })
  installed.set(context, policy)
})

/**
 * One installation per context. Capture replaces the read-only handler before navigation.
 * @category layers
 */
export const PageSocketsLive = Layer.succeed(PageSockets, PageSockets.of({ install }))
