/**
 * Bridge document events to the owner. Each id belongs to exactly one frame in one browser context.
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Semaphore from "effect/Semaphore"

import type { BrowserContext, Frame, JSHandle, Page } from "playwright-core"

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
const installed = new WeakMap<BrowserContext, MutableRef.MutableRef<Handler>>()
const failure = "Could not install the document socket guard."

type Receiver = JSHandle<(event: S.JsonObject) => void>

const releaseReceiver = (receiver: Receiver) =>
  Effect.tryPromise({ try: () => receiver.dispose(), catch: () => failure }).pipe(
    Effect.ignore({ log: "Debug", message: "The socket document already released its event receiver" })
  )

interface Entry {
  readonly start: Effect.Effect<void>
  readonly checkDocument: () => void
  readonly page: PageSocket
  readonly receive: (command: PageSocketRequest) => void
  readonly dispose: () => void
}

const entry = (input: {
  readonly frame: Frame
  readonly request: Extract<PageSocketRequest, { readonly _tag: "Open" }>
  readonly handle: Handler
  readonly remove: () => void
  readonly fork: (effect: Effect.Effect<void>) => void
}): Entry => {
  const { frame, request, remove, fork } = input
  const { id, url, protocols } = request
  let live = true
  let onMessage: Parameters<SocketPeer["onMessage"]>[0] = () => undefined
  let pendingClose: { readonly code: number; readonly reason: string } | undefined
  let onClose: Parameters<SocketPeer["onClose"]>[0] = (code, reason) => {
    pendingClose = { code, reason }
  }
  let receiver: Receiver | undefined
  const dispose = () => {
    if (!live) return
    live = false
    remove()
    if (receiver !== undefined) fork(releaseReceiver(receiver))
    onClose(1000, "")
  }
  const delivery = Semaphore.makeUnsafe(1)
  // The handle belongs to the original execution context. Frame.evaluate would send a queued
  // reply to the next document if navigation won the race with delivery.
  const notify = (event: S.JsonObject) => {
    const target = receiver
    if (target === undefined) return dispose()
    fork(
      Effect.tryPromise({
        try: () => target.evaluate((deliver, packet) => deliver(packet), event),
        catch: () => failure
      }).pipe(
        Effect.asVoid,
        Effect.catch(() => Effect.sync(dispose)),
        Effect.ensuring(
          event["type"] === "close" ? releaseReceiver(target).pipe(Effect.andThen(Effect.sync(remove))) : Effect.void
        ),
        delivery.withPermits(1)
      )
    )
  }
  const checkDocument = () => {
    const target = receiver
    // During startup the receiver lookup itself checks the original document.
    if (target === undefined) return
    fork(
      Effect.tryPromise({ try: () => target.evaluate(() => true), catch: () => failure }).pipe(
        Effect.asVoid,
        Effect.catch(() => Effect.sync(dispose))
      )
    )
  }
  const ended: PageSocket["ended"] = (event) => {
    if (!live) return
    live = false
    // Keep acknowledging late sends while queued messages drain before close.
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
    close: ({ code, reason = "" }) => Effect.sync(() => ended({ code, reason, clean: true })),
    onMessage: (listener) => {
      onMessage = listener
    },
    onClose: (listener) => {
      onClose = listener
      if (pendingClose !== undefined) listener(pendingClose.code, pendingClose.reason)
    }
  }
  const start = Effect.gen(function* () {
    // The schema confines the embedded id to exactly 32 hexadecimal characters.
    const target = yield* Effect.tryPromise({
      try: () => frame.evaluateHandle<(event: S.JsonObject) => void>('globalThis.__mapSocketReceiver("' + id + '")'),
      catch: () => failure
    })
    if (!live) return yield* releaseReceiver(target)
    receiver = target
    const present = yield* Effect.tryPromise({
      try: () => target.evaluate((deliver) => typeof deliver === "function"),
      catch: () => failure
    })
    if (!present || !live) return dispose()
    yield* input.handle(page)
  }).pipe(Effect.catch(() => Effect.sync(dispose)))
  return { page, receive, dispose, start, checkDocument }
}

const binding = (input: {
  readonly context: BrowserContext
  readonly policy: MutableRef.MutableRef<Handler>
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
    page.on("framenavigated", (frame) => {
      for (const item of entries.pipe(MutableHashMap.values, A.fromIterable)) {
        if (item.page.frame === frame) item.checkDocument()
      }
    })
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
    const item = entry({
      frame,
      request,
      handle: MutableRef.get(input.policy),
      remove: () => MutableHashMap.remove(entries, request.id),
      fork: input.fork
    })
    MutableHashMap.set(entries, request.id, item)
    input.fork(item.start)
    return true
  }
}

const install: PageSocketsShape["install"] = Effect.fn("PageSockets.install")(function* ({
  context,
  handle
}: Parameters<PageSocketsShape["install"]>[0]): Effect.fn.Return<void, string> {
  const existing = installed.get(context)
  if (existing !== undefined) {
    MutableRef.set(existing, handle)
    return
  }
  const policy = MutableRef.make(handle)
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
 * @category services
 */
export const PageSocketsLive = PageSockets.of({ install })
