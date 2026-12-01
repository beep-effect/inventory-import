/**
 * Focus given back by the page. The rule that would hurt if wrong: `move` runs only when the first focus that comes
 * back lands on an element with the mark the caller names, and only within the time it names; after either, the
 * listener is gone and a later focus is left alone. Node has no document, so the page is a stand-in.
 *
 * @packageDocumentation
 */

import { describe, expect, it, vi } from "@effect/vitest"
import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as TestClock from "effect/testing/TestClock"

import { focusReturned } from "@beep/browser/Focus.browser"

/** A stand-in page: the returned function gives focus back to an element that has the attribute `mark`, or none. */
const focusEvents = Effect.fnUntraced(function* (): Effect.fn.Return<
  (marks: ReadonlyArray<string>) => void,
  never,
  Scope.Scope
> {
  const document = new EventTarget()
  class Element {
    readonly marks: ReadonlyArray<string>
    constructor(marks: ReadonlyArray<string>) {
      this.marks = marks
    }

    hasAttribute(name: string): boolean {
      return A.contains(this.marks, name)
    }
  }
  yield* Effect.addFinalizer(() => Effect.sync(() => vi.unstubAllGlobals()))
  vi.stubGlobal("document", document)
  vi.stubGlobal("HTMLElement", Element)
  return (marks) => {
    const back = new Event("focusin")
    Object.defineProperty(back, "target", { value: new Element(marks) })
    document.dispatchEvent(back)
  }
})

describe("focusReturned", () => {
  it.effect(
    "runs move once, for the mark the caller names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const giveBack = yield* focusEvents()
      const move = vi.fn()
      const waiting = yield* Effect.forkScoped(
        focusReturned({ marked: "data-open-button", move, within: Duration.millis(500) }),
        { startImmediately: true }
      )
      giveBack(["data-open-button"])
      const answer = yield* Fiber.join(waiting)
      expect(answer).toStrictEqual(O.some(undefined))
      giveBack(["data-open-button"])
      expect(move).toHaveBeenCalledTimes(1)
    })
  )

  it.effect(
    "leaves focus alone when it lands on an element without the mark",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const giveBack = yield* focusEvents()
      const move = vi.fn()
      const waiting = yield* Effect.forkScoped(
        focusReturned({ marked: "data-open-button", move, within: Duration.millis(500) }),
        { startImmediately: true }
      )
      giveBack(["data-import-button"])
      const answer = yield* Fiber.join(waiting)
      expect(answer).toStrictEqual(O.some(undefined))
      expect(move).not.toHaveBeenCalled()
    })
  )

  it.effect(
    "stops waiting at the time the caller names",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
      const giveBack = yield* focusEvents()
      const move = vi.fn()
      const waiting = yield* Effect.forkScoped(
        focusReturned({ marked: "data-open-button", move, within: Duration.millis(500) }),
        { startImmediately: true }
      )
      yield* TestClock.adjust(Duration.millis(500))
      const answer = yield* Fiber.join(waiting)
      expect(answer).toStrictEqual(O.none())
      giveBack(["data-open-button"])
      expect(move).not.toHaveBeenCalled()
    })
  )
})
