/**
 * What the measuring command reads of the app's own offline page: when it asked its worker, when the answer came and
 * when the words were on screen. It keeps times and the kind of each request, never what a request holds.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Clock from "effect/Clock"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { BrowserContext, Page } from "playwright-core"

import { Invariant } from "@inventory/kernel/Invariant"

import type { StepThrew } from "../Journey/Journey.errors.ts"
import { step } from "../Journey/Sample.task.ts"

interface Asked {
  readonly id: string
  readonly kind: string
  readonly at: number
}

interface Answered {
  readonly id: string
  readonly at: number
}

// Another limit ends the wait. A tab in the background may draw nothing, so the page is not asked at each frame.
const unhurried = { timeout: 0, polling: 50 }

declare global {
  interface Window {
    /** Each request this page sent to the worker that owns the database, by the machine's clock. */
    offlineAsked: Array<Asked>
    /** Each message that names a request, in the order they came. */
    offlineAnswered: Array<Answered>
  }
}

/**
 * Note each request of the page and its answer from the page's first script on. The page and its worker run unchanged.
 *
 * @category programs
 */
export const watchRequests = (context: BrowserContext): Effect.Effect<void, StepThrew> =>
  step(() =>
    context.addInitScript(() => {
      if (location.pathname !== "/offline-import/") return
      const asked: Array<Asked> = []
      const answered: Array<Answered> = []
      window.offlineAsked = asked
      window.offlineAnswered = answered
      window.BroadcastChannel = class extends BroadcastChannel {
        constructor(name: string) {
          super(name)
          this.addEventListener("message", (event: MessageEvent<any>) => {
            const at = performance.timeOrigin + performance.now()
            const id = event.data?.id
            if (typeof id === "string") answered.push({ id, at })
          })
        }
        override postMessage(message: any) {
          const kind = message?.command?._tag
          if (typeof kind === "string")
            asked.push({ id: message.id, kind, at: performance.timeOrigin + performance.now() })
          super.postMessage(message)
        }
      }
    })
  ).pipe(Effect.asVoid)

/**
 * The page once it rests: its status line, and what stands above and beside the table.
 *
 * @category models
 */
export interface Resting {
  /** When it was found so, by the machine's clock. */
  readonly at: number
  readonly status: string
  readonly rows: O.Option<number>
  readonly ready: O.Option<number>
}

const numberIn = (input: { readonly text: string; readonly found: RegExp }): O.Option<number> =>
  Str.match(input.found)(input.text).pipe(O.flatMap(A.get(1)), O.map(Number))

/**
 * Wait until the page has ended what it was doing. Its status line then differs from `before`, or shows a refusal.
 *
 * @category programs
 */
export const resting = Effect.fn("OfflineMeasure.resting")(function* (input: {
  readonly page: Page
  readonly before: string
}): Effect.fn.Return<Resting, StepThrew> {
  const { before, page } = input
  const found = yield* step(() =>
    page.waitForFunction(
      (before) => {
        const status = document.querySelector("[role=status], [role=alert]")?.textContent ?? ""
        if (status === before || /^(?:$|Checking|Working|Saving|Reading)/.test(status)) return false
        return { at: performance.timeOrigin + performance.now(), status, text: document.body.textContent ?? "" }
      },
      before,
      unhurried
    )
  )
  const read = yield* step(() => found.jsonValue())
  if (read === false) return yield* Effect.die(Invariant.make({ message: "The page was asked before it rested" }))
  const { at, status, text } = read
  return {
    at,
    status,
    rows: numberIn({ text, found: /Provisional totals · (\d+) rows/ }),
    ready: numberIn({ text, found: /Ready (\d+) · Needs a decision/ })
  }
})

/**
 * The status line as it reads now.
 *
 * @category programs
 */
export const statusOf = (page: Page): Effect.Effect<string, StepThrew> =>
  step(() => page.evaluate(() => document.querySelector("[role=status], [role=alert]")?.textContent ?? ""))

/**
 * Wait until every row on screen was compared with the copied inventory. Gives when that was.
 *
 * @category programs
 */
export const compared = Effect.fn("OfflineMeasure.compared")(function* (
  page: Page
): Effect.fn.Return<number, StepThrew> {
  const found = yield* step(() =>
    page.waitForFunction(
      () => {
        const text = document.body.textContent ?? ""
        const isCompared = /Inventory last verified/.test(text) && !/Inventory check pending/.test(text)
        return isCompared ? performance.timeOrigin + performance.now() : 0
      },
      undefined,
      unhurried
    )
  )
  return yield* step(() => found.jsonValue())
})

/**
 * Wait until a page's status line reads these words. Gives when it did.
 *
 * @category programs
 */
export const showing = Effect.fn("OfflineMeasure.showing")(function* (input: {
  readonly page: Page
  readonly status: string
}): Effect.fn.Return<number, StepThrew> {
  const { page, status } = input
  const found = yield* step(() =>
    page.waitForFunction(
      (wanted) =>
        document.querySelector("[role=status]")?.textContent === wanted
          ? performance.timeOrigin + performance.now()
          : 0,
      status,
      unhurried
    )
  )
  return yield* step(() => found.jsonValue())
})

/**
 * One request as the page saw it.
 *
 * @category models
 */
export interface Request {
  readonly kind: string
  readonly at: number
  readonly answered: O.Option<number>
}

const ofTheCopy = S.is(S.Literal("Compare"))

/**
 * The requests for the draft sent since a moment, in order. Questions to the copied inventory are not among them.
 *
 * @category programs
 */
export const requestsSince = Effect.fn("OfflineMeasure.requestsSince")(function* (input: {
  readonly page: Page
  readonly since: number
}): Effect.fn.Return<ReadonlyArray<Request>, StepThrew> {
  const { page, since } = input
  const { answered, asked } = yield* step(() =>
    page.evaluate(() => ({ asked: window.offlineAsked, answered: window.offlineAnswered }))
  )
  return A.map(
    A.filter(asked, ({ at, kind }) => !ofTheCopy(kind) && at >= since),
    ({ at, id, kind }) => ({
      kind,
      at,
      answered: O.map(
        A.findFirst(answered, (one) => one.id === id),
        (one) => one.at
      )
    })
  )
})

/**
 * The longest wait for one answer. A request without one has waited until now.
 *
 * @category programs
 */
export const longestWait = Effect.fnUntraced(function* (
  requests: ReadonlyArray<Request>
): Effect.fn.Return<O.Option<Duration.Duration>> {
  const now = yield* Clock.currentTimeMillis
  const waits = A.map(requests, ({ answered, at }) => O.getOrElse(answered, () => now) - at)
  return A.isReadonlyArrayEmpty(waits) ? O.none() : O.some(Duration.millis(A.reduce(waits, 0, Num.max)))
})
