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

import { afterEach, beforeEach, vi } from "vitest"

import { DraftPlace } from "@inventory/catalog-domain/Draft/values/DraftPlace.value"
import { askImportAgain, importReviewOf } from "@inventory/catalog-web/Import/Imports.atoms"
import { settle } from "@inventory/client/TestWorld"

import { importId } from "../support/catalog.ts"
import { opened, shown } from "../support/openReview.ts"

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
  "is asked for again after a save where a request from before it is still out",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const page = yield* opened
    yield* page.drawn
    yield* page.land
    page.registry.refresh(importReviewOf(importId))
    yield* settle
    yield* page.pressed(2)
    expect(page.asked()).toBe(3)
    yield* page.landLast
    expect(page.asked()).toBe(4)
    yield* page.land
    expect(shown(page.registry)).toEqual({ change: O.some(1), waiting: false })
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
