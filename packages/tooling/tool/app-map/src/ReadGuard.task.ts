/**
 * The guard on a browser context that a spec or a recording drives: every request is judged by the target's policy
 * before it leaves the browser, and only reads are released.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"

import type { BrowserContext, Route } from "playwright-core"

import { Decision, refuse } from "./Guard.rules.ts"
import { GuardRequest } from "./Guard.schema.ts"
import { guard } from "./RequestGuard.rules.ts"
import { makeSessionPace } from "./SessionPace.task.ts"
import type { Target } from "./Target.schema.ts"
import { RecordList } from "./Target.schema.ts"

/**
 * One request the guard kept from the server.
 *
 * @category models
 */
export interface Refused {
  readonly method: string
  readonly url: string
  readonly reason: string
}

const reads = ["GET", "HEAD", "OPTIONS"]
const unjournaled = "A write is sent only through the capture command's journaled route"

/**
 * Route every request and WebSocket of the context through the target's guard, before the first page opens.
 *
 * **Details**
 *
 * A read the guard passes is released; one over the target's pace waits in the session's budget (`makeSessionPace`). A write is refused even
 * when its rule would pass it: a write must be named in the record list before it is sent, and the journaled route
 * that does that belongs to `map capture`. Every WebSocket is closed before it reaches the server. Each refusal is
 * handed to `onRefusal`.
 *
 * @category programs
 */
export const installReadGuard = Effect.fn("Map.installReadGuard")(function* (input: {
  readonly context: BrowserContext
  readonly target: Target
  readonly onRefusal: (refused: Refused) => void
}): Effect.fn.Return<void, string> {
  const { context, target, onRefusal } = input
  const services = yield* Effect.context<never>()
  const records = RecordList.make({ target: target.id, entries: [] })
  const pace = yield* makeSessionPace(target)

  const block = Effect.fnUntraced(function* ({
    route,
    reason
  }: {
    readonly route: Route
    readonly reason: string
  }): Effect.fn.Return<void> {
    const request = route.request()
    onRefusal({ method: request.method(), url: request.url(), reason })
    yield* Effect.tryPromise({ try: () => route.abort("blockedbyclient"), catch: () => "already settled" }).pipe(
      Effect.ignore({ log: "Debug", message: "A refused request was already settled when aborted" })
    )
  })

  const judge = Effect.fnUntraced(function* (route: Route): Effect.fn.Return<void, string> {
    const request = route.request()
    const url = request.url()
    const method = request.method()
    const headers = yield* Effect.tryPromise({
      try: () => request.allHeaders(),
      catch: () => "Could not read a request's headers"
    })
    const body = request.postData()
    const decide = (apiRequestsLastMinute: number): Decision => {
      const decision = guard({
        target,
        records,
        req: GuardRequest.make({
          url,
          method,
          headers,
          ...(body === null ? {} : { body }),
          socket: false,
          apiRequestsLastMinute
        })
      })
      return Decision.guards.Pass(decision) && !A.contains(reads, method) ? refuse(unjournaled) : decision
    }
    const decision = yield* pace.request(url, decide)
    if (!Decision.guards.Pass(decision))
      return yield* block({
        route,
        reason: Decision.guards.Refuse(decision) ? decision.reason : "Refused by the guard"
      })
    return yield* Effect.tryPromise({ try: () => route.fallback(), catch: () => "Could not release a read" })
  })

  const handle = (route: Route) =>
    Effect.runPromiseWith(services)(
      judge(route).pipe(Effect.catchCause(() => block({ route, reason: "The guard could not judge the request" })))
    )

  yield* Effect.tryPromise({
    try: () =>
      context.routeWebSocket(/.*/, (socket) => {
        onRefusal({ method: "WEBSOCKET", url: socket.url(), reason: "Sockets are refused in a guarded test" })
        return socket.close({ code: 1008, reason: "Refused by the mapping guard" })
      }),
    catch: () => "Could not install the socket guard"
  })
  yield* Effect.tryPromise({
    try: () => context.route("**/*", handle),
    catch: () => "Could not install the request guard"
  })
})
