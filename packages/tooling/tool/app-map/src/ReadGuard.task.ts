/**
 * The read guard on a browser a spec or a recording drives: every request of every target is judged by the target's
 * policy before it leaves the browser, only reads are released, and every socket is refused.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"

import type { BrowserContext } from "playwright-core"

import type { BrowserRequest, Refused, RequestJudge } from "./BrowserGuard.task.ts"
import { interceptBrowser, peerConstructors, refuseConstructors } from "./BrowserGuard.task.ts"
import type { Decision } from "./Guard.rules.ts"
import { Decision as Decisions, refuse } from "./Guard.rules.ts"
import { GuardRequest } from "./Guard.schema.ts"
import { guard } from "./RequestGuard.rules.ts"
import { makeSessionPace } from "./SessionPace.task.ts"
import type { Target } from "./Target.schema.ts"
import { RecordList } from "./Target.schema.ts"
import { closingSocket } from "./internal/locked.ts"

const reads = ["GET", "HEAD", "OPTIONS"]
const unjournaled = "A write is sent only through the capture command's journaled route"

/**
 * The judge of a read-only session: the target's policy, paced by the session's budget, and no write
 *
 * **Details**
 *
 * A read the policy passes is released; one over the target's pace waits in the session's budget
 * (`makeSessionPace`). A write is refused even when its rule would pass it: a write must be named in the record list
 * before it is sent, and the journaled route that does that belongs to `map capture`.
 *
 * @category constructors
 */
export const makeReadJudge = Effect.fn("Map.makeReadJudge")(function* (target: Target): Effect.fn.Return<RequestJudge> {
  const records = RecordList.make({ target: target.id, entries: [] })
  const pace = yield* makeSessionPace(target)
  return (request: BrowserRequest) => {
    const decide = (apiRequestsLastMinute: number): Decision => {
      const decision = guard({
        target,
        records,
        req: GuardRequest.make({
          url: request.url,
          method: request.method,
          headers: request.headers,
          ...(request.body === undefined ? {} : { body: request.body }),
          socket: false,
          apiRequestsLastMinute
        })
      })
      return Decisions.guards.Pass(decision) && !A.contains(reads, request.method) ? refuse(unjournaled) : decision
    }
    return pace.request(request.url, decide)
  }
})

// A page's other sockets, and its peer connections: Playwright's socket route holds `WebSocket` only.
const refusePageSockets =
  refuseConstructors({
    names: ["WebSocketStream", "WebTransport"],
    message: "Sockets are refused under the mapping guard"
  }) +
  "\n" +
  refuseConstructors({ names: peerConstructors, message: "Peer connections are refused under the mapping guard" })

/**
 * Refuse every socket a page of the context opens: each `WebSocket` is closed before it reaches the server, and
 * `WebSocketStream`, `WebTransport` and the peer-connection constructors are refusals in every frame
 *
 * **Details**
 *
 * No DevTools domain holds a socket's handshake, so a page's socket is refused in the page: Playwright's
 * `routeWebSocket` replaces the frame's `WebSocket` in every document, popups and `about:blank` frames included.
 * A worker's sockets are refused by the browser-wide guard (`interceptBrowser`). Each refusal is handed to
 * `onRefusal`.
 *
 * @category programs
 */
export const installSocketGuard = Effect.fn("Map.installSocketGuard")(function* (input: {
  readonly context: BrowserContext
  readonly onRefusal: (refused: Refused) => void
}): Effect.fn.Return<void, string> {
  const { context, onRefusal } = input
  yield* Effect.tryPromise({
    try: () =>
      context.routeWebSocket(
        /.*/,
        closingSocket({
          code: 1008,
          reason: "Refused by the mapping guard",
          onSocket: (socket) =>
            onRefusal({ method: "WEBSOCKET", url: socket.url(), reason: "Sockets are refused under the mapping guard" })
        })
      ),
    catch: (cause) => "Could not install the socket guard: " + Formatter.format(cause)
  })
  yield* Effect.tryPromise({
    try: () => context.addInitScript(refusePageSockets),
    catch: (cause) => "Could not install the socket guard: " + Formatter.format(cause)
  })
})

/**
 * Guard a context's browser for reading: every request of every target is judged before it leaves the browser, and
 * every socket of the context's pages is refused, before the first page opens.
 *
 * **Details**
 *
 * The browser is intercepted once (`interceptBrowser` with {@link makeReadJudge}), its pages, popups, frames and
 * workers alike; the context gets the socket guard ({@link installSocketGuard}). Each refusal is handed to
 * `onRefusal`. Playwright's own request route is not installed: it saw only the pages' requests, which the browser
 * already holds, and a request held by both deadlocked a popup's POST.
 *
 * @category programs
 */
export const installReadGuard = Effect.fn("Map.installReadGuard")(function* (input: {
  readonly context: BrowserContext
  readonly target: Target
  readonly onRefusal: (refused: Refused) => void
}): Effect.fn.Return<void, string> {
  const { context, target, onRefusal } = input
  const judge = yield* makeReadJudge(target)
  // Hold the browser's requests first, install the socket guard while offline before any page opens, then go online.
  yield* interceptBrowser({
    owner: context,
    judge,
    onRefusal,
    beforeOnline: installSocketGuard({ context, onRefusal })
  })
})
