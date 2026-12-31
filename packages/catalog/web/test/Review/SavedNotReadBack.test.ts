/**
 * A decision the server has stored while the review that holds it could not be read. It is saved: the page never says
 * otherwise, never sends it again, goes on drawing it, and asks for the review again by itself. Import waits for that
 * review.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as TestClock from "effect/testing/TestClock"

import { afterEach, beforeEach, vi } from "vitest"

import { importReviewOf } from "@inventory/catalog-web/Import/Imports.atoms"
import { settle } from "@inventory/client/TestWorld"

import { importId } from "../support/catalog.ts"
import { browser, opened, shown } from "../support/openReview.ts"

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
