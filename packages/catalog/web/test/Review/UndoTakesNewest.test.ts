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
import * as TestClock from "effect/testing/TestClock"

import { afterEach, beforeEach, vi } from "vitest"

import { settle } from "@inventory/client/TestWorld"

import { answerUnreadable, opened } from "../support/openReview.ts"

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
