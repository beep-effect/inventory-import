/**
 * Observe the real worker's committed replies in disposable test profiles only. A fresh Read after a process
 * restart is the durable observation. The page never receives SQL, a raw connection or an inspection command.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { BrowserContext, Page } from "playwright-core"

import { Change, Command, Draft, Enrollment, Reply, Request } from "@inventory/catalog-local/Draft"

import type { StepThrew } from "./Journey.errors.ts"
import { JourneyFailed } from "./Journey.errors.ts"
import { step, stepLimit } from "./Sample.task.ts"

declare global {
  interface Window {
    csvObservations: {
      readonly messages: Array<unknown>
      /** How many questions this page has asked its copy of the inventory, and the id of the last. */
      asked: number
      question: string
      /** The number of the last question that was answered, and of the last whose answer is on screen. */
      answered: number
      shown: number
      stopAt: number
      writes: number
      stopped: boolean
      /** The number of the write that waits for its permission, and what gives it that. */
      holdAt: number
      goOn?: () => void
    }
  }
}

/**
 * How long a change may take to reach a reader of the feed, in milliseconds. A browser learns of it at the end of its
 * long poll, and may wait a round more to compare.
 *
 * @category constants
 */
export const feedLimit = 2 * stepLimit

/**
 * A failing browser check must leave a specific, safe reason.
 *
 * @category programs
 */
export const ensure = (message: string) => (ok: boolean) =>
  ok ? Effect.void : Effect.fail(JourneyFailed.make({ message }))

/**
 * Select a bundled migration fixture for the first private worker only. Retry starts the normal worker.
 *
 * @category programs
 */
export const firstWorker =
  (page: Page) => (fixture: "private-csv" | "private-csv-rejected" | "private-csv-corrected") =>
    step(() =>
      page.addInitScript((name) => {
        let first = true
        window.Worker = class extends Worker {
          constructor(url: string | URL, options?: WorkerOptions) {
            const replace = first && options?.name === "private-csv"
            super(url, replace ? { ...options, name } : options)
            if (replace) first = false
          }
        }
      }, fixture)
    )

/**
 * Watch the app's own channel. To interrupt a write, withhold only the designated permission challenge
 * in the owning tab. Closing that tab terminates the real worker with its transaction still open.
 *
 * @category programs
 */
export const observe = (context: BrowserContext) =>
  step(() =>
    context.addInitScript(() => {
      if (location.pathname !== "/offline-import/") return
      window.csvObservations = {
        ...{ messages: [], stopAt: 0, writes: 0, stopped: false, holdAt: 0 },
        ...{ asked: 0, question: "", answered: 0, shown: 0 }
      }
      const log = window.csvObservations
      window.BroadcastChannel = class extends BroadcastChannel {
        constructor(name: string) {
          super(name)
          if (/^csv-v1-[0-9a-f]{64}-[0-9a-f-]{36}$/.test(name)) {
            this.addEventListener("message", (event: MessageEvent<any>) => {
              if (event.data?._tag === "Compared" && event.data.id === log.question) log.answered = log.asked
            })
            this.addEventListener("message", (event: MessageEvent<unknown>) => {
              // Another channel in the same origin sees both the request and its later reply.
              const wire = event.data
              if (typeof wire === "object" && wire !== null && !("command" in wire)) log.messages.push(wire)
            })
          }
        }
        override postMessage(message: any) {
          super.postMessage(message)
          if (message?.command?._tag !== "Compare") return
          log.asked++
          log.question = message.id
          log.shown = log.answered
        }
      }
      window.Worker = class extends Worker {
        constructor(url: string | URL, options?: WorkerOptions) {
          super(url, options)
          if (options?.name === "private-csv")
            this.addEventListener("message", (event: MessageEvent<unknown>) => {
              if (event.data !== "CheckWrite") return
              log.writes++
              if (log.writes === log.stopAt) {
                event.stopImmediatePropagation()
                log.stopped = true
              }
              if (log.writes === log.holdAt) {
                event.stopImmediatePropagation()
                const { data, ports } = event
                log.goOn = () => this.dispatchEvent(new MessageEvent("message", { data, ports: [...ports] }))
              }
            })
        }
      }
    })
  )

/**
 * Wait until the page has put on screen the answer to a question that it asked its copy of the inventory from now on.
 *
 * **Details**
 *
 * A question on its way may have been answered from what the copy held before. The page asks one at a time and shows
 * an answer before it asks again, so an answer counts once the page has asked its next question.
 *
 * @category programs
 */
export const askedAgain = (page: Page) =>
  step(() => page.evaluate(() => window.csvObservations.asked)).pipe(
    Effect.flatMap((before) =>
      step(() =>
        page.waitForFunction((before) => window.csvObservations.shown > before, before, { timeout: feedLimit })
      )
    ),
    Effect.asVoid
  )

/**
 * Halt at the next write's second permission check. Staging has inserted its chunks at this point.
 * A row change has advanced the revision and is about to insert the pending decision.
 *
 * @category programs
 */
export const interruptNext = (page: Page) =>
  step(() =>
    page.evaluate(() => {
      const log = window.csvObservations
      log.stopAt = log.writes + 2
    })
  )

/**
 * Do something while the next write waits for its first permission, before the database has changed, then let it go on.
 *
 * **Gotchas**
 *
 * The worker waits a minute for its permission. What is done meanwhile has to be over by then.
 *
 * @category programs
 */
export const beforeNextWrite = (page: Page) =>
  Effect.fnUntraced(function* <A, E>(input: {
    /** Causes the write. */
    readonly cause: Effect.Effect<void, E>
    readonly meanwhile: Effect.Effect<A, E>
  }): Effect.fn.Return<A, E | StepThrew> {
    yield* step(() =>
      page.evaluate(() => {
        const log = window.csvObservations
        log.holdAt = log.writes + 1
      })
    )
    yield* input.cause
    yield* step(() => page.waitForFunction(() => window.csvObservations.goOn !== undefined))
    const done = yield* input.meanwhile
    yield* step(() =>
      page.evaluate(() => {
        const log = window.csvObservations
        log.goOn?.()
        delete log.goOn
      })
    )
    return done
  })

const replies = (page: Page) =>
  step(() => page.evaluate(() => window.csvObservations.messages)).pipe(
    Effect.map((messages) =>
      A.filterMap(
        messages,
        Filter.fromPredicateOption((message) => Reply.decodeUnknownOption(message))
      )
    )
  )

const summarize = (draft: Draft) => {
  const encode = (intent: Draft["pending"][number]) => ({
    id: intent.id,
    tab: intent.tab,
    revision: intent.revision,
    after: O.getOrNull(intent.after),
    change: Change.match(intent.change, {
      Match: ({ choice }) => ({
        field: choice.field,
        by: choice.by,
        column: O.getOrNull(choice.column),
        at: choice.at
      }),
      Edit: ({ row, observed, patch }) => ({ row, observed, field: patch.column, value: patch.value })
    })
  })
  return {
    file: draft.source.id,
    chunks: A.map(draft.source.chunks, (chunk) => ({ number: chunk.seq, rows: chunk.rows.length })),
    reviewing: draft.reviewing,
    revision: draft.revision,
    missing: A.map(Draft.inputs(draft).missing, (entry) => entry.field),
    pending: A.map(draft.pending, encode),
    redo: A.map(draft.redo, encode)
  }
}

interface Observation {
  readonly record: ReturnType<typeof summarize>
  readonly owner: Extract<Reply, { readonly _tag: "Owner" }>
  readonly draft: Draft
}

const verifySource = (draft: Draft) => {
  const { table } = Draft.inputs(draft)
  const row = A.head(table.rows)
  return ensure("The saved source or chunk sequence changed.")(
    draft.source.start.rowCount === 25 &&
      draft.source.chunks.length === draft.source.start.chunkCount &&
      table.rows.length === 25 &&
      O.exists(
        row,
        (first) => first.rowNumber === 2 && first.cells[0]?.text === "SHH-9574" && first.cells[6]?.text === "3845"
      )
  )
}

const unanswered = JourneyFailed.make({ message: "No current worker answer for the private CSV." })

/** The last saved draft and the last owner that this tab heard of. The page looks for them, because each draft is whole. */
const lastHeard = (page: Page) =>
  step(() =>
    page.evaluate(() => {
      let saved: unknown
      let owner: unknown
      for (const message of window.csvObservations.messages) {
        if (typeof message !== "object" || message === null || !("_tag" in message)) continue
        if (message._tag === "Saved") saved = message
        if (message._tag === "Owner") owner = message
      }
      return { owner, saved }
    })
  ).pipe(
    Effect.map(({ owner, saved }) =>
      O.all({
        saved: Reply.decodeUnknownOption(saved).pipe(O.filter(Reply.guards.Saved)),
        owner: Reply.decodeUnknownOption(owner).pipe(O.filter(Reply.guards.Owner))
      })
    )
  )

/**
 * The draft of any file as the worker last saved it, and who answered. {@link stateOf} also checks that it is the
 * sample's.
 *
 * @category getters
 */
export const savedState = Effect.fn("journey.savedState")(function* (
  page: Page
): Effect.fn.Return<Observation, StepThrew | JourneyFailed> {
  const heard = yield* lastHeard(page)
  if (O.isNone(heard)) return yield* unanswered
  const { owner, saved } = heard.value
  if (O.isNone(saved.draft) || saved.owner !== owner.owner) return yield* unanswered
  const draft = saved.draft.value
  return { record: summarize(draft), draft, owner }
})

/**
 * Decode the latest real response and its worker identity. Return only the facts used by the journey.
 *
 * @category programs
 */
export const stateOf = Effect.fn("journey.stateOf")(function* (
  page: Page
): Effect.fn.Return<Observation, StepThrew | JourneyFailed> {
  const state = yield* savedState(page)
  yield* verifySource(state.draft)
  return state
})

/**
 * The name of the database an enrollment keeps in reserve for a full disk.
 *
 * @category getters
 */
export const reserveOf = ({ scope }: Pick<Enrollment, "scope">) => Enrollment.reserve(scope)

/**
 * One command for the latest revision with a deliberately reused id. The unique key must refuse the insert
 * and roll back the preceding revision update. No request is retried by this probe.
 *
 * @category programs
 */
export const collide = Effect.fn("journey.collide")(function* (
  page: Page
): Effect.fn.Return<void, StepThrew | JourneyFailed> {
  const { draft, owner } = yield* stateOf(page)
  const last = A.last(draft.pending)
  if (O.isNone(last) || !Change.guards.Edit(last.value.change))
    return yield* JourneyFailed.make({ message: "No pending edit for the duplicate-key check." })
  const tab = SecureRandom.uuidV4Unsafe()
  const command = Command.cases.Apply.make({
    id: draft.source.id,
    revision: draft.revision,
    change: last.value.change
  })
  const request = Request.make({ id: last.value.id, enrollment: owner.enrollment, owner: owner.owner, tab, command })
  const wire = yield* Request.encodeEffect(request).pipe(JourneyFailed.mapError())
  const channel = Enrollment.channel(owner.enrollment)
  const prior = yield* step(() =>
    page.evaluate(
      ({ channel, wire }) => {
        const before = window.csvObservations.messages.length
        const sender = new BroadcastChannel(channel)
        sender.postMessage(wire)
        sender.close()
        return before
      },
      { channel, wire }
    )
  )
  yield* step(() => page.waitForFunction((prior) => window.csvObservations.messages.length > prior, prior))
  const answers = yield* replies(page)
  yield* ensure("The worker did not refuse the duplicate edit.")(
    A.some(answers, (reply) => Reply.guards.Failed(reply) && reply.tab === tab && reply.id === request.id)
  )
})

const isSkuMapping = ({ after, change }: Draft["pending"][number]) =>
  O.isNone(after) &&
  Change.guards.Match(change) &&
  change.choice.field === "sku" &&
  change.choice.by === "Person" &&
  O.contains(change.choice.column, 0)

const isQuantityEdit = (change: Change) =>
  Change.guards.Edit(change) &&
  change.row === "row-2" &&
  change.patch.column === "quantityOnHand" &&
  change.observed === "3845" &&
  change.patch.value === "3846"

/**
 * The private history must contain a single SKU mapping and its one dependent edit, with no redo tail.
 *
 * @category programs
 */
export const verifyEdit = Effect.fn("journey.verifyEdit")(function* (
  page: Page
): Effect.fn.Return<void, StepThrew | JourneyFailed> {
  const { draft } = yield* stateOf(page)
  const map = A.head(draft.pending)
  const press = A.last(draft.pending)
  const retained = ensure("The private history did not retain the exact mapping and dependent edit.")
  yield* retained(draft.reviewing && draft.pending.length === 2 && A.isReadonlyArrayEmpty(draft.redo))
  if (O.isNone(map) || O.isNone(press)) return yield* retained(false)
  yield* retained(isSkuMapping(map.value))
  yield* retained(press.value.id !== map.value.id && O.contains(press.value.after, map.value.id))
  yield* retained(isQuantityEdit(press.value.change))
})
