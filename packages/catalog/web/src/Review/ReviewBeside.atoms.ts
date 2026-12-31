/**
 * What an act on an import changes beside its review: the import's own view and the member's undo history. The rule this
 * file protects: each act has both asked for after it, and the view never while a review of the import is asked for again.
 * The view does not name the change it holds, so what is known of it is when it was last asked for. The undo history is
 * asked for with the receipt of the newest act this tab saved, and offers nothing until it holds that act: Undo would
 * take back an earlier decision than the one the person just made.
 *
 * @packageDocumentation
 */

import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import type * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { perKey } from "@beep/browser/PerKey"

import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { ImportNotFound, NotPermitted } from "@inventory/catalog-domain/Import/Import.rejection"
import { apiRuntime, later, press as submit } from "@inventory/client/Api.runtime"
import { waitUntil } from "@inventory/client/Member.runtime"
import { failureOf } from "@inventory/client/SayError.rules"
import { NotSignedIn } from "@inventory/kernel/AccessError"
import { ReviewHistory } from "@inventory/review/Draft/values/ReviewHistory.value"

import { catalogKeys } from "../Catalog.data.ts"
import { catalogModel } from "../Catalog.runtime.ts"
import { readReviewHistory } from "../Draft/ReviewHistoryAct.rules.ts"
import { importViewOf } from "../Import/ImportView.atoms.ts"
import { importReviewOf } from "../Import/Imports.atoms.ts"

/** One import on one page. */
interface PageImport {
  readonly registry: AtomRegistry.AtomRegistry
  readonly id: ImportId
}

/**
 * The longest one request waits for another to end before it leaves beside it: a request that hangs holds nothing for
 * good.
 *
 * @category constants
 */
export const waitsAtMost = Duration.seconds(30)

/**
 * The longest an answer the page waits for may take before it is asked for again. A page's own request has no limit of
 * its own, so a server that always needs longer than a save's own read is given is still read here.
 */
const longestAskedAnswer = Duration.minutes(3)

/** Whether the server said that the import is not there, or not for this member: asking again changes nothing. */
const isRefusedRead = (asked: AsyncResult.AsyncResult<unknown, unknown>): boolean =>
  asked.pipe(
    AsyncResult.cause,
    O.flatMap(failureOf),
    O.exists(P.some([ImportNotFound.is, NotPermitted.is, NotSignedIn.is]))
  )

/**
 * How long after its last change an answer the page still needs is asked for again: none where asking is no use.
 *
 * @category getters
 */
export const asksAgainAfter = (asked: AsyncResult.AsyncResult<unknown, unknown>): O.Option<Duration.Duration> => {
  if (asked.waiting) return O.some(longestAskedAnswer)
  return isRefusedRead(asked) ? O.none() : O.some(waitsAtMost)
}

/**
 * Asks after each `wait` for as long as this runs, or never where there is none. Asking again while a request is out
 * ends that one and changes nothing on the page, so the wait starts over by itself.
 *
 * @category programs
 */
export const askedEvery = ({
  wait,
  ask
}: {
  readonly wait: O.Option<Duration.Duration>
  readonly ask: () => void
}): Effect.Effect<void> =>
  O.match(wait, {
    onNone: () => Effect.void,
    onSome: (wait) => Effect.sleep(wait).pipe(Effect.andThen(Effect.sync(ask)), Effect.forever)
  })

/** An act the server has stored for this tab: its change, and the receipt a read waits for to hold it. */
interface SavedAct {
  readonly change: number
  readonly commits: Parameters<typeof readReviewHistory>[0]["atLeast"]
}

const newestSavedOf = perKey((_id: ImportId) => Atom.make<SavedAct>({ change: 0, commits: [] }).pipe(Atom.keepAlive))

/** The change the review on screen holds. */
const changeShown = ({ registry, id }: PageImport): number =>
  importReviewOf(id)
    .peek(registry)
    .pipe(O.match({ onNone: () => 0, onSome: ({ place }) => place.change }))

/**
 * The steps the member can undo and redo on an import, as the model has them, and how far they reach: to the newest of
 * them, or to the change of the review on screen as they were asked for where that is later. The server gives reviews
 * and histories one place, so a step missing from an answer that reaches past it is not the member's to undo.
 */
const reviewHistoryOf = perKey((id: ImportId) =>
  catalogModel.queried(
    (client, { registry }) => {
      const shown = changeShown({ registry, id })
      return readReviewHistory({ client, importId: id, atLeast: registry.get(newestSavedOf(id)).commits }).pipe(
        Effect.map((read) => Struct.assign(read, { reaches: Num.max(read.reaches, shown) }))
      )
    },
    { keep: "Page", reactivityKeys: catalogKeys.importRead(id) }
  )
)

const nothingOffered = ReviewHistory.make({ undo: [], redo: [] })

/**
 * The history where it reaches the newest act this tab saved. That it was asked for with the act's receipt is not
 * enough: it still stops before a group act whose rows are on their way.
 */
const heldHistoryOf = perKey((id: ImportId) =>
  Atom.readable((get) =>
    get(reviewHistoryOf(id)).pipe(
      AsyncResult.value,
      O.filter(({ reaches }) => reaches >= get(newestSavedOf(id)).change)
    )
  )
)

/**
 * What the member can undo and redo on an import: nothing while the history read is from before an act this tab saved.
 *
 * @category constructors
 */
export const offeredHistoryOf = perKey((id: ImportId) =>
  Atom.map(heldHistoryOf(id), O.match({ onNone: () => nothingOffered, onSome: ({ stacks }) => stacks }))
)

const historyAskedAfterOf = perKey((id: ImportId) =>
  Atom.readable((get) =>
    get(newestSavedOf(id)).change === 0 || O.isSome(get(heldHistoryOf(id)))
      ? O.none()
      : asksAgainAfter(get(reviewHistoryOf(id)))
  )
)

/** Has the history asked for again while it offers nothing for want of a saved act, however the last request went. */
const askedUntilOffered = perKey((id: ImportId) =>
  apiRuntime.atom((get) =>
    askedEvery({ wait: get(historyAskedAfterOf(id)), ask: () => get.registry.refresh(reviewHistoryOf(id)) })
  )
)

/**
 * Keeps the undo history of an import read while a screen offers it.
 *
 * @category constructors
 */
export const followHistoryOf = perKey((id: ImportId) =>
  Atom.readable((get) => {
    get.mount(reviewHistoryOf(id).back)
    get.mount(askedUntilOffered(id))
  })
)

/** What this page knows of its requests for an import's view and its undo history. */
interface BesideAsked {
  /** How many times both were asked for. */
  readonly count: number
  /** The change the review on screen held as they were last asked for: their answers hold every act up to it. */
  readonly holds: number
  /** The change up to which the undo history last asked for holds every act, where it holds this tab's newest one. */
  readonly history: number
  /** Whether they are asked for once the review that is out has ended. */
  readonly afterReview: boolean
}

const besideAskedOf = perKey((_id: ImportId) =>
  Atom.make(() => MutableRef.make<BesideAsked>({ count: 0, holds: 0, history: 0, afterReview: false })).pipe(
    Atom.keepAlive
  )
)

/**
 * Asks for the undo history as it is now, whatever is known of the one asked for last.
 *
 * @category programs
 */
export const askHistory = ({ registry, id }: PageImport): void => {
  const change = changeShown({ registry, id })
  MutableRef.update(registry.get(besideAskedOf(id)), (asked) =>
    Struct.assign(asked, { history: Num.max(asked.history, change) })
  )
  registry.refresh(reviewHistoryOf(id))
}

/**
 * Takes an act the server has stored for this tab, and asks for the undo history that holds it: at once, not after the
 * review, so that the person can take back the act they just made.
 *
 * @category programs
 */
export const savedBeside = ({ registry, id, ...saved }: PageImport & SavedAct): void => {
  if (saved.change <= registry.get(newestSavedOf(id)).change) return
  registry.set(newestSavedOf(id), saved)
  MutableRef.update(registry.get(besideAskedOf(id)), Struct.assign({ history: saved.change }))
  askHistory({ registry, id })
}

/**
 * Takes the newest saved act a tab's queue holds, which another page can have saved: the one before a reload, or a tab
 * that closed. Its receipt is not kept, so a history asked for can lack the act, and is asked for again until it holds it.
 *
 * @category programs
 */
export const keptBeside = ({ registry, id, change }: PageImport & Pick<SavedAct, "change">): void =>
  registry.update(newestSavedOf(id), (saved) => (change > saved.change ? { change, commits: [] } : saved))

/** Whether the undo history asked for last has ended with no use: it failed, or lacks the newest act this tab saved. */
const historyFellShort = ({ registry, id }: PageImport): boolean => {
  const history = reviewHistoryOf(id)
  if (!registry.getNodes().has(history)) return false
  const read = registry.get(history)
  return !read.waiting && (AsyncResult.isFailure(read) || O.isNone(registry.get(heldHistoryOf(id))))
}

/** Asks for the undo history unless the one asked for last holds every act up to a change, or is to hold it. */
const askHistoryUpTo = ({ registry, id, change }: PageImport & { readonly change: number }): void => {
  if (historyFellShort({ registry, id }) || MutableRef.get(registry.get(besideAskedOf(id))).history < change)
    askHistory({ registry, id })
}

/** Asks for the import's view now, and for the undo history where the last one may lack an act up to a change. */
const askBesideUpTo = ({ registry, id, change }: PageImport & { readonly change: number }): void => {
  const shown = changeShown({ registry, id })
  MutableRef.update(registry.get(besideAskedOf(id)), (asked) =>
    Struct.assign(asked, { count: asked.count + 1, holds: Num.max(asked.holds, shown) })
  )
  importViewOf(id).askAgain(registry, O.none())
  askHistoryUpTo({ registry, id, change: Num.max(change, shown) })
}

/**
 * Asks for the import's view now, and for the undo history where the last one asked for is from before the review on
 * screen: a save asks for its history as it is answered, and one more request would answer the same.
 *
 * @category programs
 */
export const askBeside = ({ registry, id }: PageImport): void => askBesideUpTo({ registry, id, change: 0 })

/** Asks for both once the review that is out has landed or failed. */
const besideAfterReview = apiRuntime.fn<PageImport>()(
  ({ registry, id }) =>
    waitUntil({ registry, atom: importReviewOf(id), ready: ({ waiting }) => !waiting }).pipe(
      Effect.timeoutOption(waitsAtMost),
      Effect.andThen(Effect.sync(() => askBeside({ registry, id }))),
      Effect.ensuring(
        Effect.sync(() => MutableRef.update(registry.get(besideAskedOf(id)), Struct.assign({ afterReview: false })))
      )
    ),
  { concurrent: true }
)

/**
 * Asks for the review again where the page holds one, and for the import's view once it has landed or failed: the
 * review of a large file is most of what the server can hold at once. The undo history is a small read and is asked for
 * at once where the last one failed.
 *
 * @category programs
 */
export const askReviewAgain = ({ registry, id }: PageImport): void => {
  const asked = registry.get(besideAskedOf(id))
  const review = importReviewOf(id)
  if (registry.getNodes().has(review)) registry.refresh(review)
  askHistoryUpTo({ registry, id, change: changeShown({ registry, id }) })
  if (MutableRef.get(asked).afterReview) return
  MutableRef.update(asked, Struct.assign({ afterReview: true }))
  submit({ registry, write: besideAfterReview, value: { registry, id }, ended: () => undefined })
}

/** An act the page heard of, and what it knew of its requests then. */
interface ActHeard extends PageImport {
  readonly change: number
  readonly count: number
  /** Whether this tab is sending acts, whose saves ask for both by themselves. */
  readonly sending: Atom.Atom<boolean>
}

/**
 * Asks for both for an act heard, once this tab sends nothing. Where the view was asked for since then, or is about to
 * be, only the undo history is asked for, and only where the last one may lack the act: a save asks for its history
 * before its review is read, so the request for the view after it says nothing of an act heard in between.
 */
const besideAfterAct = apiRuntime.fn<ActHeard>()(
  ({ registry, id, change, count, sending }) =>
    waitUntil({ registry, atom: sending, ready: (isSending) => !isSending }).pipe(
      Effect.timeoutOption(waitsAtMost),
      Effect.andThen(
        Effect.sync(() => {
          const asked = MutableRef.get(registry.get(besideAskedOf(id)))
          const isViewAsked = asked.afterReview || asked.count > count || asked.holds >= change
          return isViewAsked ? askHistoryUpTo({ registry, id, change }) : askBesideUpTo({ registry, id, change })
        })
      )
    ),
  { concurrent: true }
)

/**
 * Takes an act a follower of the import hears of, whoever made it, and has the import's view and the undo history asked
 * for once after it.
 *
 * **Details**
 *
 * An act of this tab is heard while its save is still being read back, and that save asks for both: so an act heard
 * while this tab sends waits until the sending stops. The view is asked for then only where no request for it has left
 * since, and the history only where the one asked for last may lack the act: one of another tab or person, heard after
 * this tab's save had asked for its own. A group's act is heard twice under one number; the second time is answered for
 * by a request that left after a review holding that number, unless the history that came lacks this tab's own act. A
 * save that hangs holds an act back for `waitsAtMost` and no longer.
 *
 * @category programs
 */
export const heardBeside = ({ registry, id, change, sending }: Omit<ActHeard, "count">): void => {
  const { count } = MutableRef.get(registry.get(besideAskedOf(id)))
  later(registry, () =>
    submit({
      registry,
      write: besideAfterAct,
      value: { registry, id, change, count, sending },
      ended: () => undefined
    })
  )
}
