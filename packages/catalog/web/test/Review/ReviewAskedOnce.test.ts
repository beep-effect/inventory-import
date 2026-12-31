/**
 * How often an open Review step asks for its review. A request may take many seconds, so what the page hears while one
 * is out must not end it, and must not be lost either: the answer that lands is compared with what was heard, and the
 * review is asked for once more only where it is behind.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import type * as Scope from "effect/Scope"
import * as Struct from "effect/Struct"
import * as TestClock from "effect/testing/TestClock"

import { afterEach, beforeEach, vi } from "vitest"

import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { askImportAgain, importReviewOf } from "@inventory/catalog-web/Import/Imports.atoms"
import { followSuggestionPassOf } from "@inventory/catalog-web/Review/ReviewSuggestions.atoms"
import { settle } from "@inventory/client/TestWorld"

import { importId } from "../support/catalog.ts"
import { answerUnreadable, browser, opened, shown } from "../support/openReview.ts"

beforeEach(() => {
  vi.stubGlobal("window", new EventTarget())
})
afterEach(() => vi.unstubAllGlobals())

it.effect(
  "is asked for once on opening, though the page hears the import's last act and its matching meanwhile",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.decided(2)
    yield* page.drawn
    expect(page.asked()).toBe(1)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(1), waiting: false })
    expect(page.asked()).toBe(1)
  })
)

it.effect(
  "is asked for once on opening an import nobody has decided anything on",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(0), waiting: false })
    expect(page.asked()).toBe(1)
  })
)

it.effect.each([
  { act: "came while the person was on Match", before: false, asks: 2 },
  { act: "is in the answer already", before: true, asks: 1 }
])(
  "compares a read that is still out on coming back from Match: the last act $act",
  Effect.fnUntraced(function* ({ before, asks }): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    if (before) yield* page.decided(2)
    yield* page.reading
    yield* Effect.scoped(page.reviewing)
    yield* settle
    if (!before) yield* page.decided(2)
    yield* page.reviewing
    expect(page.asked()).toBe(1)
    yield* page.land
    expect(page.asked()).toBe(asks)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(1), waiting: false })
    expect(page.asked()).toBe(asks)
  })
)

it.effect.each([
  { watch: "opens anew", drawnBefore: false },
  { watch: "is held and says nothing", drawnBefore: true }
])(
  "asks once over the answer Match read, where no act was ever made and the watch $watch",
  Effect.fnUntraced(function* ({ drawnBefore }): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.reading
    // The follower of matches stands from one step to the other: it has said its matching already.
    yield* page.matching
    if (drawnBefore) yield* Effect.scoped(page.reviewing)
    yield* page.land
    yield* settle
    expect(page.asked()).toBe(1)
    yield* page.reviewing
    expect(page.asked()).toBe(2)
    yield* page.land
    expect(page.asked()).toBe(2)
  })
)

it.effect(
  "lets a read land that left before a colleague's acts, and is then asked for once more",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    const viewed = page.viewed()
    yield* page.decided(2)
    yield* page.decided(3)
    // The import's own view names no act, so it is read again at each.
    expect([page.asked(), page.viewed()]).toEqual([1, viewed + 2])
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(0), waiting: true })
    expect(page.asked()).toBe(2)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(2), waiting: false })
    // An act heard while nothing is out asks at once.
    yield* page.decided(4)
    expect(page.asked()).toBe(3)
  })
)

it.effect(
  "asks again when a group act's rows arrive while a read that has none of them is out",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* Ref.set(page.rowsOnTheWay, true)
    yield* page.decided(2)
    expect(page.asked()).toBe(2)
    yield* Ref.set(page.rowsOnTheWay, false)
    yield* page.rowsArrive
    expect(page.asked()).toBe(2)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(0), waiting: true })
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(1), waiting: false })
    expect(page.asked()).toBe(3)
  })
)

it.effect(
  "compares the answer that landed, not a newer one a screen gave while it was out",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    const review = importReviewOf(importId)
    yield* page.drawn
    yield* page.land
    page.registry.refresh(review)
    yield* settle
    yield* page.decided(2)
    const held = yield* Effect.fromOption(review.peek(page.registry)).pipe(Effect.orDie)
    page.registry.set(review, Struct.assign(held, { place: DraftPlace.make({ change: 1, standing: "Open" }) }))
    yield* settle
    expect(page.asked()).toBe(2)
    yield* page.land
    expect(page.asked()).toBe(3)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(1), waiting: false })
  })
)

it.effect(
  "asks once over an answer the page held before it was drawn again, whatever that answer has reached",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.decided(2)
    yield* page.drawn.pipe(Effect.andThen(page.land), Effect.scoped)
    expect(page.asked()).toBe(1)
    yield* settle
    yield* page.drawn
    expect(shown(page.registry)).toEqual({ change: O.some(1), waiting: true })
    expect(page.asked()).toBe(2)
    yield* page.land
    expect(page.asked()).toBe(2)
  })
)

it.effect(
  "asks once more after a read that failed while an act waited, and leaves the next failure alone",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* Ref.set(page.refusing, true)
    yield* page.decided(2)
    yield* page.land
    expect(page.asked()).toBe(2)
    yield* page.land
    yield* settle
    expect(page.asked()).toBe(2)
  })
)

it.effect(
  "is always asked for when what changed has no number: a stored item, or a refused confirm",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    askImportAgain({ registry: page.registry, id: importId })
    yield* settle
    expect(page.asked()).toBe(2)
  })
)

it.effect(
  "is asked for once for a decision made here: the read its save brings, though the page hears the act as well",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* page.pressed(2)
    expect(page.asked()).toBe(2)
    yield* page.land
    yield* page.rowsArrive
    expect([shown(page.registry), page.holding()]).toEqual([{ change: O.some(1), waiting: false }, 0])
    expect(page.asked()).toBe(2)
  })
)

it.effect(
  "is asked for once more when the read a save brings is from before the act, and the page does not hear the act",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* Ref.set(page.unheard, true)
    yield* Ref.set(page.rowsOnTheWay, true)
    yield* page.pressed(2)
    expect(page.asked()).toBe(2)
    yield* Ref.set(page.rowsOnTheWay, false)
    yield* page.land
    // Breaks when a save does not look at whether its own read holds the act: nothing else asks before 30 seconds.
    expect([shown(page.registry), page.asked()]).toEqual([{ change: O.some(0), waiting: true }, 3])
    yield* page.land
    expect([shown(page.registry), page.holding()]).toEqual([{ change: O.some(1), waiting: false }, 0])
    expect(page.asked()).toBe(3)
  })
)

it.effect(
  "is asked for once more when a colleague decides after the read of a save here has left",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* page.pressed(2)
    yield* page.decided(3)
    expect(page.asked()).toBe(2)
    yield* page.land
    expect(page.asked()).toBe(3)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(2), waiting: false })
    expect(page.asked()).toBe(3)
  })
)

it.effect(
  "is asked for after a save only once a request from before it has landed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    page.registry.refresh(importReviewOf(importId))
    yield* settle
    yield* page.pressed(2)
    // Breaks when the save's own read leaves beside the one that is out: the server then holds two reviews at once.
    expect(page.asked()).toBe(2)
    yield* page.land
    // That one left before the act, so it does not hold it.
    expect(page.asked()).toBe(3)
    yield* page.land
    expect([shown(page.registry), page.holding()]).toEqual([{ change: O.some(1), waiting: false }, 0])
    expect(page.asked()).toBe(3)
  })
)

it.effect(
  "is asked for after a save beside one that hangs, once 30 seconds have passed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    page.registry.refresh(importReviewOf(importId))
    yield* settle
    yield* page.pressed(2)
    expect([page.asked(), page.holding()]).toEqual([2, 1])
    // Breaks when the save waits for the hanging review without a limit: Import would be held for good.
    yield* TestClock.adjust("30 seconds")
    yield* settle
    expect(page.asked()).toBe(3)
    yield* page.landLast
    expect([page.notSaved(), page.holding()]).toEqual([0, 0])
  })
)

it.effect.each([
  { act: "was stored before the page closed", stored: true, asks: 1 },
  { act: "never arrived", stored: false, asks: 2 }
])(
  "is never asked for twice at once on opening with a decision of this tab still waiting, which $act",
  Effect.fnUntraced(function* ({ stored, asks }): Effect.fn.Return<void, never, Scope.Scope> {
    const { page: opening } = yield* browser
    const unanswered = yield* Effect.scoped(
      Effect.gen(function* () {
        const page = yield* opening
        yield* page.drawn
        yield* page.land
        const lost = stored ? page.answersLost : page.savesHang
        yield* Ref.set(lost, true)
        yield* page.pressed(2)
        return lost
      })
    )
    yield* Ref.set(unanswered, false)
    const page = yield* opening
    const before = page.asked()
    yield* page.drawn
    // Breaks when the save's own read leaves beside the review the page opened with.
    expect([page.asked() - before, page.holding()]).toEqual([1, 1])
    yield* page.land
    expect(page.asked() - before).toBe(asks)
    yield* page.land
    expect([shown(page.registry), page.holding()]).toEqual([{ change: O.some(1), waiting: false }, 0])
    expect(page.asked() - before).toBe(asks)
  })
)

it.effect(
  "is asked for again when a save is refused",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* Ref.set(page.demoted, true)
    yield* page.pressed(2)
    expect([page.asked(), page.holding()]).toEqual([2, 1])
  })
)

it.effect(
  "is asked for again where a save's own read lands over a newer one that left after it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* page.pressed(2)
    yield* page.decided(3)
    page.registry.refresh(importReviewOf(importId))
    yield* settle
    yield* page.landLast
    expect(shown(page.registry)).toEqual({ change: O.some(2), waiting: false })
    expect(page.asked()).toBe(3)
    yield* page.land
    expect(page.asked()).toBe(4)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(2), waiting: false })
    expect(page.asked()).toBe(4)
  })
)

it.effect(
  "asks for the import's own view once for a decision made here, after its review and not beside it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    const viewed = page.viewed()
    yield* page.pressed(2)
    // Breaks when an act heard while its save is still being read back asks for the view at once.
    expect([page.asked(), page.viewed()]).toEqual([2, viewed])
    yield* page.land
    // Breaks when the act is asked for once more as it is heard again, its rows arrived.
    yield* page.rowsArrive
    expect([page.asked(), page.viewed()]).toEqual([2, viewed + 1])
  })
)

it.effect(
  "asks for the import's own view after a colleague's act that was heard while a save here was being read back",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    const viewed = page.viewed()
    yield* page.pressed(2)
    yield* page.decided(3)
    expect(page.viewed()).toBe(viewed)
    yield* page.land
    // One request, which left after both acts.
    expect(page.viewed()).toBe(viewed + 1)
    yield* page.land
    // Breaks when a later act is taken for one the view has been asked for already.
    yield* page.decided(4)
    expect(page.viewed()).toBe(viewed + 2)
  })
)

it.effect(
  "asks for the import's own view after a colleague's act while a save here hangs, within 30 seconds",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    yield* Ref.set(page.savesHang, true)
    yield* page.pressed(2)
    const viewed = page.viewed()
    yield* page.decided(3)
    expect(page.viewed()).toBe(viewed)
    // Breaks when an act heard waits for the sending to stop without a limit.
    yield* TestClock.adjust("30 seconds")
    yield* settle
    expect(page.viewed()).toBe(viewed + 1)
  })
)

it.effect(
  "asks for the import's own view only once the review asked for after a failed read has ended",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    const viewed = page.viewed()
    // A lost connection has the same request tried once more before it fails, which would count here as another one.
    yield* Ref.set(page.failure, answerUnreadable)
    yield* Ref.set(page.lost, true)
    yield* page.pressed(2)
    yield* page.land
    // Breaks when both are asked for at the same moment.
    expect([page.asked(), page.viewed()]).toEqual([3, viewed])
    yield* page.land
    // Breaks when only a review that landed has the view asked for.
    expect([page.asked(), page.viewed()]).toEqual([3, viewed + 1])
    yield* page.pressed(3)
    yield* page.land
    yield* page.land
    // Breaks when the first failure is remembered as still waiting for its review.
    expect(page.viewed()).toBe(viewed + 2)
  })
)

it.effect(
  "is asked for once when a pass of suggestions ends, and shows them",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* Effect.acquireRelease(
      Effect.sync(() => page.registry.mount(followSuggestionPassOf(importId))),
      (unmount) => Effect.sync(unmount)
    )
    yield* page.land
    yield* page.suggested
    // Breaks when the end of a pass refreshes the review and tells its keys as well, or does neither.
    expect(page.asked()).toBe(2)
    yield* page.land
    expect([page.asked(), shown(page.registry).waiting]).toEqual([2, false])
  })
)

it.effect(
  "is asked for once by a second tab that hears a decision of the first, and so is the import's own view",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { page: opening } = yield* browser
    const first = yield* opening
    const second = yield* opening
    yield* first.drawn
    yield* second.drawn
    yield* first.land
    const [asked, viewed] = [first.asked(), first.viewed()]
    yield* first.pressed(2)
    yield* first.land
    yield* first.land
    // Breaks when the second tab holds the act back for a save that is not its own.
    expect(shown(second.registry)).toEqual({ change: O.some(1), waiting: false })
    expect([first.asked() - asked, first.viewed() - viewed]).toEqual([2, 2])
  })
)
