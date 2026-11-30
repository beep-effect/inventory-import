/**
 * The Review step keeps its waiting row focused when the confirm dialog closes.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"
import * as TestClock from "effect/testing/TestClock"

import { vi } from "vitest"

import { restoreReviewFocus } from "../src/internal/browser.ts"

const focusEvents = Effect.fnUntraced(function* (): Effect.fn.Return<(onImport: boolean) => void, never, Scope.Scope> {
  const document = new EventTarget()
  class Element {
    readonly onImport: boolean
    constructor(onImport: boolean) {
      this.onImport = onImport
    }

    hasAttribute(name: string): boolean {
      return this.onImport && name === "data-import-button"
    }
  }
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      vi.unstubAllGlobals()
    })
  )
  vi.stubGlobal("document", document)
  vi.stubGlobal("HTMLElement", Element)
  return (onImport) => {
    const restored = new Event("focusin")
    Object.defineProperty(restored, "target", { value: new Element(onImport) })
    document.dispatchEvent(restored)
  }
})

it.effect(
  "returns focus to the row once when the dialog restores focus within one second",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const restore = yield* focusEvents()
    const row = vi.fn()
    const handoff = yield* Effect.forkScoped(restoreReviewFocus(row), { startImmediately: true })
    restore(true)
    const result = yield* Fiber.join(handoff)
    expect(result).toEqual(O.some(undefined))
    restore(true)
    expect(row).toHaveBeenCalledTimes(1)
  })
)

it.effect(
  "removes the listener at one second and leaves later focus alone",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const restore = yield* focusEvents()
    const row = vi.fn()
    const handoff = yield* Effect.forkScoped(restoreReviewFocus(row), { startImmediately: true })
    yield* TestClock.adjust(Duration.seconds(1))
    const result = yield* Fiber.join(handoff)
    expect(result).toEqual(O.none())
    restore(true)
    expect(row).not.toHaveBeenCalled()
  })
)

it.effect(
  "leaves focus alone after the first focus target is an ordinary control",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const restore = yield* focusEvents()
    const row = vi.fn()
    const handoff = yield* Effect.forkScoped(restoreReviewFocus(row), { startImmediately: true })
    yield* TestClock.adjust(Duration.millis(100))
    restore(false)
    restore(true)
    expect(row).not.toHaveBeenCalled()
    const result = yield* Fiber.join(handoff)
    expect(result).toEqual(O.some(undefined))
  })
)
