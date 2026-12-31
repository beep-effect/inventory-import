/**
 * A decision the server has stored while the review that holds it could not be read. It is saved: the page never says
 * otherwise, never sends it again, goes on drawing it, and asks for the review again by itself. Import waits for that
 * review.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Stream from "effect/Stream"
import * as Struct from "effect/Struct"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import * as TestClock from "effect/testing/TestClock"

import { afterEach, beforeEach, vi } from "vitest"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { Keep } from "@inventory/catalog-web/Draft/values/Keep.value"
import { LinePick } from "@inventory/catalog-web/Draft/values/LinePick.value"
import { importReviewOf } from "@inventory/catalog-web/Import/Imports.atoms"
import {
  liveReviewRefusalsOf,
  liveReviewWaitingOf,
  resendLiveReviewRefusalOf,
  settleLiveReviewOf
} from "@inventory/catalog-web/Review/LiveReview.atoms"
import { settle } from "@inventory/client/TestWorld"

import { importId } from "../support/catalog.ts"
import { answerUnreadable, browser, opened, serverBroke, shown } from "../support/openReview.ts"
import { makeWebLocks } from "../support/webLocks.adapter.ts"

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget())
})
afterEach(() => vi.unstubAllGlobals())

type Page = Effect.Success<typeof opened>

/** What the page says of Ana's decisions, and what it draws of row 2. */
const said = (page: Page) => ({
  notSaved: page.notSaved(),
  holding: page.holding(),
  isOut: page.isOut(2),
  sent: page.sent()
})

/** The page drawn, with the connection lost before any further review arrives. */
const cutOff = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, never, Scope.Scope> {
  yield* page.drawn
  yield* page.land
  yield* Ref.set(page.lost, true)
})

/** Every review asked for lands, and those asked for as one lands: what waits behind them is sent and answered. */
const allLand = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void> {
  yield* page.land
  yield* page.land
  yield* page.land
})

/** The connection is back: the review asked for next lands. A failed one is asked for again after 30 seconds. */
const backAgain = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void> {
  yield* Ref.set(page.lost, false)
  yield* TestClock.adjust("30 seconds")
  yield* settle
  yield* page.land
  yield* page.land
})

it.effect(
  "is never said to be not saved, stays drawn, and lets Import go once a review asked for by itself holds it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* cutOff(page)
    yield* page.pressed(2)
    // Breaks when a failed read puts the act back as waiting: 1 not saved, and it is sent again.
    yield* page.land
    expect(said(page)).toEqual({ notSaved: 0, holding: 1, isOut: true, sent: 1 })
    yield* page.land
    yield* page.land
    expect(said(page)).toEqual({ notSaved: 0, holding: 1, isOut: true, sent: 1 })
    // Breaks when only a save's own read lets go of a saved act.
    yield* backAgain(page)
    expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: true, sent: 1 })
    expect(shown(page.registry)).toEqual({ change: O.some(1), waiting: false })
  })
)

it.effect(
  "keeps an earlier decision drawn too, which a review had already held before the reads began to fail",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* page.pressed(2)
    yield* page.land
    expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: true, sent: 1 })
    yield* Ref.set(page.lost, true)
    yield* page.pressed(3)
    yield* page.land
    yield* page.land
    // Breaks when a failed review falls back on the one before row 2's: the row is undecided again on screen.
    expect({ ...said(page), third: page.isOut(3) }).toEqual({
      notSaved: 0,
      holding: 1,
      isOut: true,
      sent: 2,
      third: true
    })
    yield* backAgain(page)
    expect({ ...said(page), third: page.isOut(3) }).toEqual({
      notSaved: 0,
      holding: 0,
      isOut: true,
      sent: 2,
      third: true
    })
  })
)

it.effect(
  "outlasts a reload: the page after it draws the decision, does not send it, and lets go of it on its first review",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { page: opening } = yield* browser
    const before = yield* Effect.scoped(
      Effect.gen(function* () {
        const page = yield* opening
        yield* cutOff(page)
        yield* page.pressed(2)
        yield* page.land
        return page.sent()
      })
    )
    expect(before).toBe(1)
    const page = yield* opening
    yield* page.drawn
    // Breaks when the queue's text forgets the receipt: the act is read as sent, waits, and is sent again.
    expect([page.notSaved(), page.holding(), page.sent()]).toEqual([0, 1, 1])
    yield* backAgain(page)
    expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: true, sent: 1 })
  })
)

it.effect(
  "gives way to a colleague's newer decision on the row in the review that lands",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    // Listens before the page does, so it hears a review before the queue lets go of what that review holds.
    const drawnOverIt: Array<boolean> = []
    const stop = page.registry.subscribe(importReviewOf(importId), () => {
      if (O.contains(shown(page.registry).change, 2)) drawnOverIt.push(page.isOut(2))
    })
    yield* cutOff(page)
    yield* page.pressed(2)
    yield* page.land
    // The review asked for again by itself fails too, so the next one that lands holds both decisions.
    yield* page.land
    yield* page.putBackByColleague({ row: 2, saw: 1 })
    expect(page.isOut(2)).toBe(true)
    yield* backAgain(page)
    stop()
    // Breaks when a saved act is drawn over a review that has passed its change, until the queue lets go of it.
    expect(drawnOverIt).toContain(false)
    expect(drawnOverIt).not.toContain(true)
    expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: false, sent: 1 })
    expect(shown(page.registry).change).toEqual(O.some(2))
  })
)

it.effect(
  "is not drawn any more once the person has taken it back, though no review holds either yet",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* cutOff(page)
    yield* page.pressed(2)
    yield* page.land
    yield* page.undone
    yield* page.land
    // Breaks when a saved undo is not looked for among the saved acts.
    expect(said(page)).toEqual({ notSaved: 0, holding: 2, isOut: false, sent: 1 })
    yield* backAgain(page)
    expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: false, sent: 1 })
  })
)

it.effect(
  "lets the person decide the same row again, which the server takes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* cutOff(page)
    yield* page.pressed(2)
    yield* page.land
    yield* page.putBack(2)
    yield* page.land
    // Breaks when the second press is sent as made on the review before the first: the server refuses it.
    expect(said(page)).toEqual({ notSaved: 0, holding: 2, isOut: false, sent: 2 })
    yield* backAgain(page)
    expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: false, sent: 2 })
    expect(shown(page.registry).change).toEqual(O.some(2))
  })
)

it.effect(
  "lets the person decide a row again that they decided and took back, all before a review was read",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* cutOff(page)
    yield* page.pressed(2)
    yield* allLand(page)
    yield* page.undone
    yield* allLand(page)
    yield* page.pressed(2)
    yield* allLand(page)
    // Breaks when a press is not raised by a saved undo: the server refuses it for the person's own undo.
    expect(said(page)).toEqual({ notSaved: 0, holding: 3, isOut: true, sent: 2 })
    yield* backAgain(page)
    expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: true, sent: 2 })
    expect(shown(page.registry).change).toEqual(O.some(3))
  })
)

it.effect(
  "lets the person take back two decisions on one row, one after the other, before a review was read",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* cutOff(page)
    yield* page.pressed(2)
    yield* allLand(page)
    yield* page.putBack(2)
    yield* allLand(page)
    yield* page.undone
    yield* allLand(page)
    expect(said(page)).toEqual({ notSaved: 0, holding: 3, isOut: true, sent: 2 })
    yield* page.undone
    yield* allLand(page)
    // Breaks when an undo is not raised by the saved undo before it: the server refuses it for that one.
    expect(said(page)).toEqual({ notSaved: 0, holding: 4, isOut: false, sent: 2 })
    yield* page.pressed(2)
    yield* allLand(page)
    expect(said(page)).toEqual({ notSaved: 0, holding: 5, isOut: true, sent: 3 })
    yield* backAgain(page)
    expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: true, sent: 3 })
  })
)

it.effect(
  "lets the person take back two decisions a review holds, before the review after either undo was read",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* allLand(page)
    yield* page.pressed(2)
    yield* allLand(page)
    yield* page.putBack(2)
    yield* allLand(page)
    yield* Ref.set(page.lost, true)
    yield* page.undone
    yield* allLand(page)
    yield* page.undone
    yield* allLand(page)
    // Breaks when only an undo of a saved act is counted in: the server refuses the second for the first.
    expect([page.notSaved(), page.holding()]).toEqual([0, 2])
    yield* backAgain(page)
    expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: false, sent: 2 })
  })
)

it.effect(
  "lets the person decide a row of a press on several rows that they took back, all before a review was read",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* cutOff(page)
    yield* page.pressedGroup([2, 3])
    yield* allLand(page)
    yield* page.undone
    yield* allLand(page)
    yield* page.pressed(2)
    yield* allLand(page)
    // Breaks when a press is not raised by a saved group's undo, which is the import's last group act.
    expect(said(page)).toEqual({ notSaved: 0, holding: 3, isOut: true, sent: 1 })
    yield* backAgain(page)
    expect([page.notSaved(), page.holding(), page.isOut(2), page.isOut(3)]).toEqual([0, 0, true, false])
  })
)

it.effect(
  "does not take in a colleague's decision on the row: the person's next one is held and shown",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* cutOff(page)
    yield* page.pressed(2)
    yield* allLand(page)
    yield* page.undone
    yield* allLand(page)
    yield* page.decidedAfterUndo({ row: 2, sawUndone: 1 })
    yield* allLand(page)
    yield* page.putBack(2)
    yield* allLand(page)
    // Breaks when a press claims more than the person's own saved acts: Ben's decision is overwritten unseen.
    expect({ notSaved: page.notSaved(), sent: page.sent() }).toEqual({ notSaved: 1, sent: 2 })
    yield* backAgain(page)
    expect(page.isOut(2)).toBe(true)
  })
)

it.effect(
  "is so for one press on several rows, and for a decision on one of them after it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* cutOff(page)
    yield* page.pressedGroup([2, 3])
    yield* page.land
    expect(said(page)).toEqual({ notSaved: 0, holding: 1, isOut: true, sent: 0 })
    yield* page.putBack(2)
    yield* page.land
    // Breaks when a press over a saved group is not raised by it: the server refuses it for the person's own group.
    expect(said(page)).toEqual({ notSaved: 0, holding: 2, isOut: false, sent: 1 })
    yield* backAgain(page)
    expect([page.notSaved(), page.holding(), page.isOut(2), page.isOut(3)]).toEqual([0, 0, false, true])
  })
)

it.effect(
  "stays drawn, and holds Import, where a colleague had decided the same before the page could read it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* cutOff(page)
    yield* page.decided(2)
    yield* page.land
    yield* page.land
    yield* page.pressed(2)
    yield* page.land
    yield* page.land
    // Breaks when an act the server answers with change 0 leaves the queue at once: the row reads as undecided.
    expect(said(page)).toEqual({ notSaved: 0, holding: 1, isOut: true, sent: 1 })
    expect(shown(page.registry).change).toEqual(O.some(0))
    // Breaks when no review's number lets go of an act that has none of its own: Import waits for good.
    yield* backAgain(page)
    expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: true, sent: 1 })
    expect(shown(page.registry)).toEqual({ change: O.some(1), waiting: false })
  })
)

it.effect(
  "is not let go of by a review that had left before the server answered that it changed nothing",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    // The review asked for as Ben's first act is heard is read by the server before his second one.
    yield* page.decided(3)
    yield* page.decided(2)
    yield* page.pressed(2)
    expect(page.asked()).toBe(2)
    yield* page.landLast
    // Breaks when any review that lands after the answer lets go of the act: this one shows the row undecided.
    expect(shown(page.registry).change).toEqual(O.some(1))
    expect(said(page)).toEqual({ notSaved: 0, holding: 1, isOut: true, sent: 1 })
    yield* page.land
    yield* page.land
    expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: true, sent: 1 })
  })
)

it.effect(
  "lets the person keep their refused decision over a colleague's, after their own unread press on other rows",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* page.decided(2)
    // Ana puts the row back without having seen Ben's decision: hers is held, and shown beside his.
    yield* page.putBack(2)
    yield* page.land
    yield* page.land
    expect({ notSaved: page.notSaved(), isOut: page.isOut(2) }).toEqual({ notSaved: 1, isOut: true })
    yield* Ref.set(page.lost, true)
    yield* page.pressedGroup([3, 4])
    yield* page.land
    page.registry.set(settleLiveReviewOf(importId), [
      LinePick.make({ rowId: "row-2", keep: Keep.cases.Side.make({ decision: O.some(RowDecision.fromFlags({})) }) })
    ])
    yield* settle
    yield* page.land
    // Breaks when "Use mine" is sent as made on the review before her group: the server refuses it for that group.
    expect(said(page)).toEqual({ notSaved: 0, holding: 2, isOut: false, sent: 2 })
    yield* backAgain(page)
    expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: false, sent: 2 })
  })
)

/** Ana's press on rows 3 and 4 is refused for her role, which she then has again, and no review arrives any more. */
const groupRefused = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void, never, Scope.Scope> {
  yield* page.drawn
  yield* Effect.acquireRelease(
    Effect.sync(() => page.registry.mount(liveReviewRefusalsOf(importId))),
    (release) => Effect.sync(release)
  )
  yield* page.land
  yield* Ref.set(page.demoted, true)
  yield* page.pressedGroup([3, 4])
  yield* page.land
  yield* Ref.set(page.demoted, false)
  yield* Ref.set(page.lost, true)
})

/** Ana presses "Save again" on what the page says is not saved. */
const saveAgain = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<void> {
  A.forEach(page.registry.get(liveReviewRefusalsOf(importId)), ({ commandId }) =>
    page.registry.set(resendLiveReviewRefusalOf(importId), commandId)
  )
  yield* settle
  yield* page.land
})

it.effect(
  "lets the person save a refused press on several rows again after their own unread decision on another row",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* groupRefused(page)
    yield* page.pressed(2)
    yield* page.land
    yield* saveAgain(page)
    // Breaks when "Save again" names the review's change only: the server refuses it for her decision on row 2.
    expect([page.notSaved(), page.holding(), page.isOut(2), page.isOut(3)]).toEqual([0, 2, true, true])
    yield* backAgain(page)
    expect([page.notSaved(), page.holding(), page.isOut(2), page.isOut(3)]).toEqual([0, 0, true, true])
  })
)

it.effect(
  "does not save a refused press on several rows over the person's own newer decision on one of them",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* groupRefused(page)
    yield* page.renamed(3)
    yield* page.land
    yield* saveAgain(page)
    yield* backAgain(page)
    // Breaks when the refused press counts in a decision that is newer than it: row 3 is left out against her word.
    expect(shown(page.registry).change).toEqual(O.some(1))
    expect(A.map(page.registry.get(liveReviewRefusalsOf(importId)), Struct.pick(["sentence", "canSave"]))).toEqual([
      {
        canSave: false,
        sentence:
          "Not saved: Leave out 2. Row 3 changed since you decided. Look at it, decide again if you still want to, then dismiss this."
      }
    ])
  })
)

it.effect(
  "lets the person save a refused undo again after their own unread press on other rows",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* page.pressed(2)
    yield* allLand(page)
    yield* Ref.set(page.demoted, true)
    yield* page.undone
    yield* allLand(page)
    yield* Ref.set(page.demoted, false)
    yield* Ref.set(page.lost, true)
    yield* page.pressedGroup([3, 4])
    yield* allLand(page)
    yield* saveAgain(page)
    yield* allLand(page)
    // Breaks when "Save again" sends the undo as it was made first: the server refuses it for her press on rows 3 and 4.
    expect([page.notSaved(), page.holding(), page.isOut(3)]).toEqual([0, 2, true])
    yield* backAgain(page)
    expect([page.notSaved(), page.holding(), page.isOut(2), page.isOut(3)]).toEqual([0, 0, false, true])
  })
)

/** The page before a reload or a closed tab: Ana leaves row 2 out as Ben did, and no review is read after it. */
const agreedUnread = Effect.fnUntraced(function* (
  opening: Effect.Effect<Page, never, Scope.Scope>
): Effect.fn.Return<void> {
  yield* Effect.scoped(
    Effect.gen(function* () {
      const page = yield* opening
      yield* cutOff(page)
      yield* page.decided(2)
      yield* page.land
      yield* page.pressed(2)
      yield* page.land
      yield* page.land
      expect(said(page)).toEqual({ notSaved: 0, holding: 1, isOut: true, sent: 1 })
      yield* Ref.set(page.lost, false)
    })
  )
})

it.effect(
  "that changed nothing is let go of by the first review after a reload, and is not sent again",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { page: opening } = yield* browser
    yield* agreedUnread(opening)
    const page = yield* opening
    yield* page.drawn
    // Breaks when the entry is read back as one that is to be sent.
    expect([page.notSaved(), page.holding(), page.sent()]).toEqual([0, 1, 1])
    yield* page.land
    // Breaks when the entry waits for a number of the page before the reload: Import then waits for good.
    expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: true, sent: 1 })
  })
)

it.effect(
  "that changed nothing is let go of once another tab took it up and a review it asked for after that has landed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { page: opening, storage } = yield* browser
    yield* agreedUnread(opening)
    vi.stubGlobal("navigator", { locks: makeWebLocks().locks })
    storage.removeItem("inventory:tab")
    const page = yield* opening
    yield* page.drawn
    // The other tab's queue is taken up once this tab holds its lock.
    yield* AtomRegistry.toStream(page.registry, liveReviewWaitingOf(importId)).pipe(
      Stream.filter((waiting) => waiting === 1),
      Stream.runHead
    )
    const asked = page.asked()
    yield* page.land
    // Breaks when the review that had left before the act was taken up lets go of it.
    expect([page.notSaved(), page.holding(), page.sent()]).toEqual([0, 1, 1])
    // Breaks when no further review is asked for: nothing else would let go of the act.
    expect(page.asked()).toBe(asked + 1)
    yield* page.land
    expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: true, sent: 1 })
  })
)

/** How many reviews are out that were asked for within this time. Then each of them lands. */
const askedWithin = Effect.fnUntraced(function* ({
  page,
  seconds
}: {
  readonly page: Page
  readonly seconds: number
}): Effect.fn.Return<number> {
  const before = page.asked()
  yield* TestClock.adjust(Duration.seconds(seconds))
  yield* settle
  const asked = page.asked() - before
  // Twice, as the read tries a lost connection once more at once.
  yield* page.land
  yield* page.land
  return asked
})

it.effect.each([
  ["the server met a fault it does not name", serverBroke],
  ["an answer came that the page cannot read", answerUnreadable],
  ["the connection was lost", O.none()]
] as const)(
  "is asked for once every 30 seconds, for as long as it takes, where %s",
  Effect.fnUntraced(function* ([, failure]): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* cutOff(page)
    if (!O.isOption(failure)) yield* Ref.set(page.failure, failure)
    yield* page.pressed(2)
    yield* page.land
    yield* page.land
    // An unreadable answer is asked for twice more, 2 seconds apart, before it stands failed.
    yield* askedWithin({ page, seconds: 2 })
    yield* askedWithin({ page, seconds: 2 })
    const asked = [
      yield* askedWithin({ page, seconds: 25 }),
      yield* askedWithin({ page, seconds: 5 }),
      yield* askedWithin({ page, seconds: 29 }),
      yield* askedWithin({ page, seconds: 1 }),
      yield* askedWithin({ page, seconds: 30 })
    ]
    // Breaks when only the read's own `back` asks again: it gives up on the first two, and Import waits for good.
    // Breaks when a review that is out does not end the wait: a second one is asked for beside it.
    expect(asked).toEqual([0, 1, 0, 1, 1])
    expect(said(page)).toEqual({ notSaved: 0, holding: 1, isOut: true, sent: 1 })
    yield* Ref.set(page.lost, false)
    const healing = yield* askedWithin({ page, seconds: 30 })
    expect(healing).toBe(1)
    expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: true, sent: 1 })
    const later = yield* askedWithin({ page, seconds: 120 })
    expect(later).toBe(0)
  })
)

it.effect(
  "is not asked for again once the server said that the import is not there",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* Ref.set(page.refusing, true)
    yield* page.pressed(2)
    yield* page.land
    yield* page.land
    // Breaks when every failure is asked again: the server is asked for an import that is gone until the page closes.
    const again = yield* askedWithin({ page, seconds: 120 })
    expect(again).toBe(0)
    expect(page.sent()).toBe(1)
  })
)

it.effect(
  "does not hold the next press for good where the review after it hangs, and is asked for once, 30 seconds later",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* page.pressed(2)
    yield* page.pressed(3)
    const asked = page.asked()
    yield* TestClock.adjust("59 seconds")
    yield* settle
    expect([page.sent(), page.asked()]).toEqual([1, asked])
    yield* TestClock.adjust("1 second")
    yield* settle
    // Breaks when a save's own read has no limit: the second press is never sent.
    // Breaks when a read that was ended is asked for again at once: the server may still be working on it.
    expect({ ...said(page), third: page.isOut(3), more: page.asked() - asked }).toEqual({
      notSaved: 0,
      holding: 2,
      isOut: true,
      sent: 2,
      third: true,
      more: 0
    })
    // Breaks when the act that waited, or one made now, asks for its own review before the 30 seconds are over.
    yield* page.pressed(4)
    expect([page.sent(), page.asked() - asked]).toEqual([3, 0])
    yield* TestClock.adjust("29 seconds")
    yield* settle
    expect(page.asked() - asked).toBe(0)
    const rested = yield* askedWithin({ page, seconds: 1 })
    expect(rested).toBe(1)
    expect({ ...said(page), third: page.isOut(3), fourth: page.isOut(4) }).toEqual({
      notSaved: 0,
      holding: 0,
      isOut: true,
      sent: 3,
      third: true,
      fourth: true
    })
    // The next press brings its review by itself again.
    yield* page.putBack(4)
    expect(page.asked() - asked).toBe(2)
    yield* page.land
    expect([page.holding(), page.isOut(4)]).toEqual([0, false])
  })
)

/** The review asked for by itself hangs, and so does the next: how many more left in each wait, until one lands. */
const hangsTwice = Effect.fnUntraced(function* (page: Page): Effect.fn.Return<ReadonlyArray<number>> {
  const askedIn = Effect.fnUntraced(function* (seconds: number): Effect.fn.Return<number> {
    const before = page.asked()
    yield* TestClock.adjust(Duration.seconds(seconds))
    yield* settle
    return page.asked() - before
  })
  expect(said(page)).toEqual({ notSaved: 0, holding: 1, isOut: true, sent: 1 })
  const waits = yield* Effect.forEach([179, 1, 179, 1], askedIn, { concurrency: 1 })
  expect(page.holding()).toBe(1)
  yield* page.landLast
  expect(said(page)).toEqual({ notSaved: 0, holding: 0, isOut: true, sent: 1 })
  return [...waits, yield* askedIn(600)]
})

it.effect(
  "is asked for again, 3 minutes later each time, where the one asked for after a read that was ended hangs too",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* page.pressed(2)
    yield* TestClock.adjust("60 seconds")
    yield* settle
    const asked = page.asked()
    yield* TestClock.adjust("30 seconds")
    yield* settle
    expect(page.asked() - asked).toBe(1)
    // Breaks when a review that is out ends the wait for good: Import is held until the person presses again.
    // Breaks when the wait does not start over: the second one that hangs is the last.
    const waits = yield* hangsTwice(page)
    expect(waits).toEqual([0, 1, 0, 1, 0])
  })
)

it.effect.each([
  ["met a fault the server does not name", serverBroke],
  ["lost its connection", O.none()]
] as const)(
  "is asked for again, 3 minutes later each time, where the save's own read %s and the one after it hangs",
  Effect.fnUntraced(function* ([, failure]): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* cutOff(page)
    if (!O.isOption(failure)) yield* Ref.set(page.failure, failure)
    yield* page.pressed(2)
    yield* page.landLast
    // The read tries a lost connection once more at once.
    if (O.isOption(failure)) yield* page.landLast
    yield* Ref.set(page.lost, false)
    // Breaks as above.
    const waits = yield* hangsTwice(page)
    expect(waits).toEqual([0, 1, 0, 1, 0])
  })
)

it.effect(
  "does not take a colleague's later decision off the page where its own read lands after a newer review",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* page.pressed(2)
    yield* page.decided(9)
    page.registry.refresh(importReviewOf(importId))
    yield* settle
    yield* page.landLast
    expect([shown(page.registry).change, page.isOut(9)]).toEqual([O.some(2), true])
    yield* page.land
    // Breaks when the save shows its own read whatever is on screen: row 9 is undecided again.
    expect([shown(page.registry).change, page.isOut(9)]).toEqual([O.some(2), true])
    yield* Ref.set(page.failure, serverBroke)
    yield* Ref.set(page.lost, true)
    yield* page.land
    expect({ ...said(page), ninth: page.isOut(9) }).toEqual({
      notSaved: 0,
      holding: 0,
      isOut: true,
      sent: 1,
      ninth: true
    })
  })
)
