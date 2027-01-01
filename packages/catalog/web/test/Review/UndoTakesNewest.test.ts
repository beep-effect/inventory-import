/**
 * Undo takes back the decision the person made last. While the undo history is not known to hold it, Undo offers
 * nothing: the step on top would be an earlier decision, and pressing it would take that one back.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Deferred from "effect/Deferred"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestClock from "effect/testing/TestClock"

import { afterEach, beforeEach, vi } from "vitest"

import { liveReviewWaitingOf } from "@inventory/catalog-web/Review/LiveReview.atoms"
import { settle } from "@inventory/client/TestWorld"

import { importId } from "../support/catalog.ts"
import { answerUnreadable, browser, opened } from "../support/openReview.ts"
import { makeWebLocks } from "../support/webLocks.adapter.ts"

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget())
})
afterEach(() => vi.unstubAllGlobals())

type Page = Effect.Success<typeof opened>

/** Ana's page with row 3 left out, saved and read back: her Undo takes it back. */
const row3Out = Effect.gen(function* (): Effect.fn.Return<Page, never, Scope.Scope> {
  const page = yield* opened
  yield* page.drawn
  yield* page.land
  yield* page.pressed(3)
  yield* page.land
  yield* page.land
  expect(page.offered()).toEqual(O.some(1))
  return page
})

const isOut = (page: Page) => ({ row2: page.isOut(2), row3: page.isOut(3) })

it.effect(
  "takes back the decision just saved while the review that holds it is still being read",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* row3Out
    yield* page.pressed(2)
    expect(page.offered()).toEqual(O.some(2))
    yield* page.undone
    yield* page.land
    yield* page.land
    yield* page.land
    expect(isOut(page)).toEqual({ row2: false, row3: true })
    expect(page.offered()).toEqual(O.some(1))
  })
)

it.effect(
  "offers nothing while the history that holds the decision just saved is on its way",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* row3Out
    const answers = yield* Deferred.make<void>()
    yield* Ref.set(page.historyAnswers, Deferred.await(answers))
    yield* page.pressed(2)
    expect(page.offered()).toEqual(O.none())
    yield* page.land
    expect(page.offered()).toEqual(O.none())
    yield* Deferred.succeed(answers, undefined)
    yield* settle
    expect(page.offered()).toEqual(O.some(2))
  })
)

it.effect(
  "takes back the decision just saved where the history lags behind the save",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* row3Out
    yield* Ref.set(page.historyBehind, true)
    yield* page.pressed(2)
    expect(page.offered()).toEqual(O.some(2))
  })
)

it.effect(
  "takes back the decision the person made in another tab while the last save here was read back",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* row3Out
    yield* page.pressed(2)
    yield* page.decidedInOtherTab(4)
    yield* page.land
    yield* page.land
    yield* page.land
    expect(page.offered()).toEqual(O.some(3))
    yield* page.undone
    yield* page.land
    yield* page.land
    yield* page.land
    expect({ ...isOut(page), row4: page.isOut(4) }).toEqual({ row2: true, row3: true, row4: false })
  })
)

it.effect(
  "takes back the decision before one a colleague replaced while its save was read back",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* row3Out
    yield* page.pressed(2)
    yield* page.putBackByColleague({ row: 2, saw: 2 })
    yield* page.land
    yield* page.land
    yield* page.land
    expect(page.offered()).toEqual(O.some(1))
    yield* page.undone
    yield* page.land
    yield* page.land
    yield* page.land
    expect(isOut(page)).toEqual({ row2: false, row3: false })
  })
)

it.effect(
  "offers nothing while the history stops before a group whose rows are on their way, and the last decision after",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* row3Out
    yield* Ref.set(page.historyThrough, 1)
    yield* page.decidedInOtherTab(4)
    yield* page.land
    yield* page.land
    yield* page.pressed(2)
    yield* page.land
    yield* page.land
    expect(page.offered()).toEqual(O.none())
    yield* Ref.set(page.historyThrough, Infinity)
    yield* page.rowsArrive
    yield* page.land
    expect(page.offered()).toEqual(O.some(3))
  })
)

it.effect.each([
  { how: "could not be read", answer: answerUnreadable, wait: Duration.seconds(30) },
  { how: "hangs", answer: Effect.never, wait: Duration.minutes(3) }
])(
  "is offered again by itself after a history that $how",
  Effect.fnUntraced(function* ({ answer, wait }): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* row3Out
    yield* Ref.set(page.historyAnswers, answer)
    yield* page.pressed(2)
    yield* page.land
    yield* page.land
    yield* TestClock.adjust("10 seconds")
    yield* settle
    expect(page.offered()).toEqual(O.none())
    yield* Ref.set(page.historyAnswers, Effect.void)
    yield* TestClock.adjust(wait)
    yield* settle
    expect(page.offered()).toEqual(O.some(2))
  })
)

it.effect(
  "offers nothing while the newest decision is still being saved",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* row3Out
    yield* Ref.set(page.savesHang, true)
    yield* page.pressed(2)
    expect(page.offered()).toEqual(O.none())
  })
)

it.effect(
  "asks for the history once for each decision",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* row3Out
    const before = page.historiesAsked()
    yield* page.pressed(2)
    yield* page.land
    yield* page.land
    yield* page.pressed(4)
    yield* page.land
    yield* page.land
    expect(page.historiesAsked() - before).toBe(2)
  })
)

/**
 * The page before a reload or a closed tab: Ana leaves rows 3 and 2 out, and no review or history reaches row 2's act,
 * as while the rows of a group before it are on their way.
 */
const row2Unread = Effect.fnUntraced(function* (
  opening: Effect.Effect<Page, never, Scope.Scope>
): Effect.fn.Return<void> {
  yield* Effect.scoped(
    Effect.gen(function* () {
      const page = yield* opening
      yield* page.drawn
      yield* page.land
      yield* page.pressed(3)
      yield* page.land
      yield* page.land
      yield* Ref.set(page.historyThrough, 1)
      yield* page.pressed(2)
      yield* page.land
      yield* page.land
      expect([page.offered(), page.holding(), page.notSaved()]).toEqual([O.none(), 1, 0])
    })
  )
})

/** The page after a reload, its first review and history read: neither reaches row 2's act. */
const reloaded = Effect.gen(function* (): Effect.fn.Return<Page, never, Scope.Scope> {
  const { page: opening } = yield* browser
  yield* row2Unread(opening)
  const page = yield* opening
  yield* page.drawn
  yield* page.land
  // Breaks when only a receipt of this page tells of a saved act: Undo offers row 3's decision.
  expect([page.offered(), page.holding(), page.notSaved()]).toEqual([O.none(), 1, 0])
  return page
})

it.effect(
  "offers nothing after a reload while the history stops before a saved act, and that act once its rows are heard of",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* reloaded
    yield* Ref.set(page.historyThrough, Infinity)
    // No time passes: what is heard has the history asked for, not the wait of 30 seconds.
    yield* page.rowsArrive
    yield* page.land
    yield* page.land
    expect(page.offered()).toEqual(O.some(2))
  })
)

it.effect(
  "asks for the history by itself after a reload, where nothing is heard of the saved act",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* reloaded
    yield* Ref.set(page.historyThrough, Infinity)
    yield* TestClock.adjust("30 seconds")
    yield* settle
    // No review has landed since. Breaks when the history is asked for again only after a receipt of this page.
    expect(page.offered()).toEqual(O.some(2))
    yield* page.land
    yield* TestClock.adjust("30 seconds")
    yield* settle
    yield* page.land
    const asked = page.historiesAsked()
    yield* TestClock.adjust("5 minutes")
    yield* settle
    // Breaks when the asking goes on once the history holds the act.
    expect([page.offered(), page.holding(), page.historiesAsked() - asked]).toEqual([O.some(2), 0, 0])
  })
)

it.effect(
  "offers nothing while the history stops before a saved act this tab took up from one that closed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { page: opening, storage } = yield* browser
    yield* row2Unread(opening)
    vi.stubGlobal("navigator", { locks: makeWebLocks().locks })
    storage.removeItem("inventory:tab")
    const page = yield* opening
    yield* page.drawn
    // The other tab's queue is taken up once this tab holds its lock.
    yield* AtomRegistry.toStream(page.registry, liveReviewWaitingOf(importId)).pipe(
      Stream.filter((waiting) => waiting === 1),
      Stream.runHead
    )
    yield* page.land
    // Breaks when only a receipt of this page tells of a saved act: Undo offers row 3's decision.
    expect([page.offered(), page.holding()]).toEqual([O.none(), 1])
    yield* Ref.set(page.historyThrough, Infinity)
    yield* page.rowsArrive
    yield* page.land
    yield* page.land
    expect(page.offered()).toEqual(O.some(2))
  })
)

it.effect(
  "offers the last step there is once a review holds a saved act that the person's history will never have",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { page: opening } = yield* browser
    yield* row2Unread(opening)
    const page = yield* opening
    yield* Ref.set(page.historyThrough, Infinity)
    // The history lacks row 2's step however often it is asked for.
    yield* Ref.set(page.historyBehind, true)
    yield* page.drawn
    yield* page.land
    yield* page.land
    // Breaks when an act stops counting as it leaves the queue: the history read before is taken to hold it.
    expect([page.offered(), page.holding()]).toEqual([O.none(), 0])
    yield* TestClock.adjust("30 seconds")
    yield* settle
    // Breaks when only the person's own steps tell how far a history reaches: Undo stays off for good.
    expect(page.offered()).toEqual(O.some(1))
  })
)

it.effect(
  "offers the last step after a reload with a saved act that changed nothing",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { page: opening } = yield* browser
    yield* Effect.scoped(
      Effect.gen(function* () {
        const page = yield* opening
        yield* page.drawn
        yield* page.land
        yield* page.pressed(3)
        yield* page.land
        yield* page.land
        yield* Ref.set(page.lost, true)
        yield* page.decided(2)
        yield* page.land
        yield* page.pressed(2)
        yield* page.land
        yield* page.land
      })
    )
    const page = yield* opening
    yield* page.drawn
    expect([page.offered(), page.holding()]).toEqual([O.some(1), 1])
  })
)
