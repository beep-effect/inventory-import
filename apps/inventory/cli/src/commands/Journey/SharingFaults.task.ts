/**
 * Break one kind of request between the private page and the server. Nothing here waits for a time: a drill waits until
 * the request that proves its fault was met.
 *
 * @packageDocumentation
 */

import * as Deferred from "effect/Deferred"
import * as Effect from "effect/Effect"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { APIResponse, BrowserContext, Request, Route } from "playwright-core"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../../../src/internal/identity.ts"
import { answeredBy } from "./AccessRoute.task.ts"
import type { StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import { step, stepLimit } from "./Sample.task.ts"
import type { SharingPurpose } from "./SharingRequest.rules.ts"
import { purposeOf } from "./SharingRequest.rules.ts"

/**
 * A request as it left the page, kept so that the drill can deliver a late copy of it.
 *
 * @category models
 */
export interface Copy {
  readonly method: string
  readonly url: string
  readonly headers: { readonly [name: string]: string }
  readonly body: string
}

/**
 * What befalls a request. `Dropped` never reaches the server. `Lost` is handled there and the page never hears of it.
 * `Held` waits in the network until the drill lets it go.
 *
 * @category models
 */
const Mishap = LiteralKit(["Dropped", "Lost", "Held"]).pipe(
  $I.annotate("Mishap", { description: "What befalls a request on its way" })
)

/**
 * One of the mishaps a request can meet.
 *
 * @category models
 */
export type Mishap = typeof Mishap.Type

/**
 * A fault in force.
 *
 * @category models
 */
export interface Fault {
  /** The first request it befell, once the server has handled a lost one. */
  readonly met: Effect.Effect<Copy, JourneyFailed>
  /** Let the held requests go on and break no more. */
  readonly end: Effect.Effect<void, StepThrew>
}

/**
 * How a typed value reads inside the body of a model request, whose arguments are JSON within JSON.
 *
 * @category formatting
 */
export const about = (value: string): string => `\\"${value}\\"`

const isPrivatePage = (request: Request) =>
  request.serviceWorker() === null && Str.includes("/offline-import/")(request.frame().url())

const copyOf = Effect.fnUntraced(function* (request: Request): Effect.fn.Return<Copy, StepThrew> {
  const headers = yield* step(() => request.allHeaders())
  return { method: request.method(), url: request.url(), headers, body: request.postData() ?? "" }
})

/** One tab, or every tab of a browser. */
type Reach = Pick<BrowserContext, "route" | "unroute">

/**
 * Break every request for `purpose` that the private page sends from now on, or only those whose body holds `about`.
 * A retry meets the same fault, so none can slip past before the drill has read what it came for.
 *
 * @category programs
 */
export const breakEvery = (reach: Reach) =>
  Effect.fnUntraced(function* (input: {
    readonly purpose: SharingPurpose
    readonly mishap: Mishap
    readonly about?: string
  }): Effect.fn.Return<Fault, StepThrew> {
    const { purpose, mishap, about: holds = "" } = input
    const met = yield* Deferred.make<Copy>()
    const released = yield* Deferred.make<void>()
    const befalls = (request: Request) =>
      isPrivatePage(request) &&
      purposeOf({ method: request.method(), url: new URL(request.url()), body: request.postData() }) === purpose &&
      Str.includes(holds)(request.postData() ?? "")
    const befall = Effect.fnUntraced(function* (route: Route): Effect.fn.Return<void, StepThrew> {
      const copy = yield* copyOf(route.request())
      const told = Deferred.succeed(met, copy)
      yield* Match.value(mishap).pipe(
        Match.when("Dropped", () => step(() => route.abort("failed")).pipe(Effect.andThen(told))),
        Match.when("Lost", () =>
          step(() => route.fetch()).pipe(Effect.andThen(told), Effect.andThen(step(() => route.abort("failed"))))
        ),
        Match.when("Held", () =>
          told.pipe(Effect.andThen(Deferred.await(released)), Effect.andThen(step(() => route.continue())))
        ),
        Match.exhaustive
      )
    })
    const handler = answeredBy((route) =>
      befalls(route.request()) ? befall(route) : step(() => route.fallback()).pipe(Effect.asVoid)
    )
    yield* step(() => reach.route("**/api/**", handler))
    return {
      met: Deferred.await(met).pipe(
        Effect.timeoutOption(stepLimit),
        Effect.flatMap(
          O.match({
            onNone: () => Effect.fail(JourneyFailed.make({ message: `The page sent no request to ${purpose}.` })),
            onSome: Effect.succeed
          })
        )
      ),
      end: Deferred.succeed(released, undefined).pipe(Effect.andThen(step(() => reach.unroute("**/api/**", handler))))
    }
  })

/**
 * Deliver a late copy of a request, with the browser's own session. The page that sent it hears nothing.
 *
 * @category programs
 */
export const deliver = (context: BrowserContext) =>
  Effect.fnUntraced(function* (
    copy: Copy
  ): Effect.fn.Return<{ readonly status: number; readonly text: string }, StepThrew> {
    const { method, url, headers, body } = copy
    const answer: APIResponse = yield* step(() => context.request.fetch(url, { method, headers, data: body }))
    const text = yield* step(() => answer.text())
    return { status: answer.status(), text }
  })
