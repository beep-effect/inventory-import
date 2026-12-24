/**
 * The read guard on a browser a spec or a recording drives: every request of every target is judged by the target's
 * policy before it leaves the browser, only reads are released, and every socket is refused.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { BrowserContext } from "playwright-core"

import type { BrowserRequest, Refused, RequestJudge } from "./BrowserGuard.task.ts"
import { interceptBrowser } from "./BrowserGuard.task.ts"
import type { Decision } from "./Guard.rules.ts"
import { Decision as Decisions, refuse } from "./Guard.rules.ts"
import { GuardRequest } from "./Guard.schema.ts"
import { PageSockets } from "./PageSocket.service.ts"
import { PageSocketsLive } from "./PageSocket.task.ts"
import { guard } from "./RequestGuard.rules.ts"
import { makeSessionPace } from "./SessionPace.task.ts"
import type { Target } from "./Target.schema.ts"
import { RecordList } from "./Target.schema.ts"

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

/**
 * Close page sockets with policy code 1008 and report each attempt. A read-only recording or test
 * never receives the server connector. Workers are held separately by the browser guard.
 *
 * @category programs
 */
export const installSocketGuard = Effect.fn("Map.installSocketGuard")(function* (input: {
  readonly context: BrowserContext
  readonly onRefusal: (refused: Refused) => void
}): Effect.fn.Return<void, string> {
  return yield* PageSockets.use((bridge) =>
    bridge.install({
      context: input.context,
      handle: (page) =>
        Effect.sync(() =>
          input.onRefusal({ method: "WEBSOCKET", url: page.url, reason: "Sockets are refused under the mapping guard" })
        ).pipe(Effect.andThen(page.close({ code: 1008, reason: "Refused by the mapping guard" })))
    })
  ).pipe(Effect.provideService(PageSockets, PageSocketsLive))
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
