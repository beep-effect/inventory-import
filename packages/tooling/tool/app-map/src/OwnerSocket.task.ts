/**
 * Only the recorder opens an admitted WebSocket. No transport handle crosses the page binding.
 * @packageDocumentation
 */

import * as NodeWS from "@effect/platform-node-shared/NodeWS"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import type { BrowserContext, Frame } from "playwright-core"

import type { PageSocket, SocketPeer } from "./PageSocket.service.ts"

const unavailable = "The recorder could not open the admitted socket."

interface FrameLine {
  readonly url: string
  readonly requestId: string
  readonly timestamp: number
  readonly kind: "SocketSent" | "SocketReceived"
  readonly opcode: number
  readonly data: string
}

const observers = new WeakMap<BrowserContext, (line: FrameLine) => void>()

/**
 * Record owner traffic alongside the browser's event streams for the recording interval only.
 * @category programs
 */
export const observeOwnerSockets = (input: {
  readonly context: BrowserContext
  readonly emit: (line: FrameLine) => void
}) =>
  Effect.acquireRelease(
    Effect.sync(() => observers.set(input.context, input.emit)),
    () => Effect.sync(() => observers.delete(input.context))
  ).pipe(Effect.asVoid)

const record = (input: {
  readonly page: PageSocket
  readonly kind: FrameLine["kind"]
  readonly data: string | Buffer
}) => {
  const { page, kind, data } = input
  observers.get(page.frame.page().context())?.({
    kind,
    url: page.url,
    requestId: page.id,
    timestamp: performance.now() / 1000,
    opcode: P.isString(data) ? 1 : 2,
    data: P.isString(data) ? data : data.toString("base64")
  })
}

const documentOrigin = (frame: Frame): string => {
  const address = frame.url()
  const parent = frame.parentFrame()
  if (parent !== null && (address === "about:blank" || address === "about:srcdoc")) return documentOrigin(parent)
  return URL.parse(address)?.origin ?? "null"
}

const sameSiteHost = (input: { readonly origin: string; readonly target: URL }): boolean => {
  const site = URL.parse(input.origin)
  return (
    site !== null &&
    site.hostname === input.target.hostname &&
    site.protocol === Str.replace(input.target.protocol, /^ws/, "http")
  )
}

const socketAddress = (address: string): URL | undefined => {
  const target = URL.parse(address)
  if (target === null || !A.contains(["ws:", "wss:"], target.protocol)) return undefined
  if (Str.isNonEmpty(target.username) || Str.isNonEmpty(target.password) || Str.isNonEmpty(target.hash))
    return undefined
  return target
}

const headers = Effect.fnUntraced(function* (page: PageSocket): Effect.fn.Return<Record<string, string>, string> {
  const target = socketAddress(page.url)
  if (target === undefined) return yield* Effect.fail(unavailable)
  const origin = documentOrigin(page.frame)
  const context = page.frame.page().context()
  const browser = context.browser()
  if (browser === null) return yield* Effect.fail(unavailable)
  const version = yield* Effect.acquireUseRelease(
    Effect.tryPromise({ try: () => browser.newBrowserCDPSession(), catch: () => unavailable }),
    (session) => Effect.tryPromise({ try: () => session.send("Browser.getVersion"), catch: () => unavailable }),
    (session) =>
      Effect.tryPromise({ try: () => session.detach(), catch: () => unavailable }).pipe(
        Effect.ignore({ log: "Debug", message: "The user agent lookup session was already detached" })
      )
  )
  const http = Str.replace(page.url, /^ws/, "http")
  const cookies = yield* Effect.tryPromise({ try: () => context.cookies(http), catch: () => unavailable })
  const sameHost = sameSiteHost({ origin, target }) && sameSiteHost({ origin: page.frame.page().url(), target })
  const cookie = pipe(
    cookies,
    A.filter((entry) => entry.partitionKey === undefined && (sameHost || entry.sameSite === "None")),
    A.map((entry) => entry.name + "=" + entry.value),
    A.join("; ")
  )
  return { Origin: origin, "User-Agent": version.userAgent, ...(Str.isEmpty(cookie) ? {} : { Cookie: cookie }) }
})

/**
 * Connect only after the capture policy passes the upgrade. The generic Socket reader omits negotiated
 * extensions and the handshake result, so this adapter uses the shared platform's NodeWS events.
 *
 * @category programs
 */
export const openOwnerSocket = Effect.fn("Map.openOwnerSocket")(function* (input: {
  readonly page: PageSocket
  readonly halted: () => boolean
}): Effect.fn.Return<SocketPeer, string> {
  const { page, halted } = input
  const handshake = yield* headers(page)
  if (halted() || !page.active()) return yield* Effect.fail(unavailable)
  const socket = yield* Effect.try({
    try: () =>
      new NodeWS.WebSocket(page.url, [...page.protocols], {
        headers: handshake,
        followRedirects: false,
        handshakeTimeout: 15000
      }),
    catch: () => unavailable
  })
  socket.binaryType = "arraybuffer"
  let message: Parameters<SocketPeer["onMessage"]>[0] = () => undefined
  let close: Parameters<SocketPeer["onClose"]>[0] = () => undefined
  socket.addEventListener("open", () => {
    if (halted() || !page.active()) return socket.close()
    page.opened({ protocol: socket.protocol, extensions: socket.extensions })
  })
  socket.addEventListener("error", () => page.failed())
  socket.addEventListener("message", (event) => {
    const data = P.isString(event.data)
      ? event.data
      : A.isArray(event.data)
        ? Buffer.concat(event.data)
        : Buffer.from(new Uint8Array(event.data))
    record({ page, kind: "SocketReceived", data })
    message(data)
  })
  socket.addEventListener("close", (event) => {
    page.ended({ code: event.code, reason: event.reason, clean: event.wasClean })
    close(event.code, event.reason)
  })
  return {
    onMessage: (listener) => {
      message = listener
    },
    onClose: (listener) => {
      close = listener
    },
    send: (data) => {
      if (halted() || !page.active() || socket.readyState !== NodeWS.WebSocket.OPEN) return
      socket.send(data)
      record({ page, kind: "SocketSent", data })
    },
    close: (code, reason = "") => Effect.try({ try: () => socket.close(code, reason), catch: () => unavailable })
  }
})
