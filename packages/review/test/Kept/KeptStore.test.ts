/**
 * A browser that refuses even to hand over its storage (some private windows) keeps nothing for the review, and that
 * is no error on the screen. The rule that would hurt if wrong: the row height and each import's saved progress would
 * fail to read, and the review region with them; here each is its default, and a choice is held for the visit. A
 * browser that hands its storage over and then refuses a write (a full disk, blocked site data) is the same: what the
 * person chose stays on the screen for the visit, and the refusal is a warning in the log, never a failure.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { throwInTest } from "@beep/test-throw"

import { kept } from "@inventory/review/Kept/Kept.atoms"
import { StorageTwin } from "@inventory/ui/StorageTwin"

describe("a browser that refuses its storage", () => {
  it.effect("reads the default, and holds what is written for the visit", () =>
    Effect.scoped(
      Effect.gen(function* () {
        yield* Effect.addFinalizer(() => Effect.sync(() => vi.unstubAllGlobals()))
        vi.stubGlobal("window", {
          get localStorage(): never {
            return throwInTest(new DOMException("The operation is insecure.", "SecurityError"))
          }
        })
        const registry = yield* Effect.acquireRelease(
          Effect.sync(() => AtomRegistry.make()),
          (registry) => Effect.sync(registry.dispose.bind(registry))
        )
        const height = kept({ key: "review:density", schema: S.String, defaultValue: () => "comfortable" })
        expect(registry.get(height)).toBe("comfortable")
        registry.set(height, "compact")
        expect(registry.get(height)).toBe("compact")
        const count = kept({ key: "review:count", schema: S.FiniteFromString, defaultValue: () => 1 })
        expect(registry.get(count)).toBe(1)
        registry.set(count, 2)
        expect(registry.get(count)).toBe(2)
      })
    )
  )
})

it.effect("warns without storage details when a kept atom's read is refused", () =>
  Effect.scoped(
    Effect.gen(function* () {
      const log = vi.spyOn(console, "log").mockImplementation(() => undefined)
      yield* Effect.addFinalizer(() =>
        Effect.sync(() => {
          log.mockRestore()
          vi.unstubAllGlobals()
        })
      )
      let refused = false
      vi.stubGlobal("window", {
        localStorage: {
          getItem: () => (refused ? throwInTest(new DOMException("private storage message", "SecurityError")) : null),
          setItem: () => undefined
        }
      })
      const registry = yield* Effect.acquireRelease(
        Effect.sync(() => AtomRegistry.make()),
        (registry) => Effect.sync(() => registry.dispose())
      )
      const missing = kept({ key: "missing-review-key", schema: S.String, defaultValue: () => "comfortable" })
      registry.mount(missing)
      expect(registry.get(missing)).toBe("comfortable")
      expect(log.mock.calls).toEqual([])

      refused = true
      const failed = kept({ key: "private-review-key", schema: S.String, defaultValue: () => "comfortable" })
      registry.mount(failed)
      expect(registry.get(failed)).toBe("comfortable")
      expect(A.map(log.mock.calls, (call) => A.drop(call, 1))).toEqual([["The browser would not read review progress"]])
    })
  )
)

it.effect(
  "holds what is chosen for the visit when the browser refuses to save it, and warns without storage details",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const log = yield* Effect.acquireRelease(
      Effect.sync(() => vi.spyOn(console, "log").mockImplementation(() => undefined)),
      (log) => Effect.sync(() => log.mockRestore())
    )
    yield* Effect.addFinalizer(() => Effect.sync(() => vi.unstubAllGlobals()))
    // What the browser kept from an earlier visit; every write to it is refused while `full` holds (a full disk).
    const shelf: Record<string, string> = { "review:density": '"comfortable"', "review:progress": '"row 12"' }
    let full = true
    const refused = (): never => throwInTest(new DOMException("private quota message", "QuotaExceededError"))
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => StorageTwin.getItem(shelf, key),
        setItem: (key: string, text: string) => {
          if (full) refused()
          shelf[key] = text
        },
        removeItem: (key: string) => {
          if (full) refused()
          delete shelf[key]
        }
      }
    })
    const registry = yield* Effect.acquireRelease(
      Effect.sync(() => AtomRegistry.make()),
      (registry) => Effect.sync(() => registry.dispose())
    )
    const height = kept({ key: "review:density", schema: S.String, defaultValue: () => "spacious" })
    const progress = kept({ key: "review:progress", schema: S.OptionFromNullOr(S.String), defaultValue: O.none })
    registry.mount(height)
    registry.mount(progress)
    expect(registry.get(height)).toBe("comfortable")
    expect(registry.get(progress)).toEqual(O.some("row 12"))
    expect(log.mock.calls).toEqual([])

    // A new row height, and the progress cleared: both refused by the browser, both kept on the screen.
    registry.set(height, "compact")
    registry.set(progress, O.none())
    expect(registry.get(height)).toBe("compact")
    expect(registry.get(progress)).toEqual(O.none())
    expect(shelf).toEqual({ "review:density": '"comfortable"', "review:progress": '"row 12"' })
    expect(A.map(log.mock.calls, (call) => A.drop(call, 1))).toEqual([
      ["The browser would not save review progress"],
      ["The browser would not save review progress"]
    ])

    // Room again: the next choice is saved, and nothing the person saw was lost on the way.
    full = false
    registry.set(height, "compact")
    expect(registry.get(height)).toBe("compact")
    expect(shelf).toEqual({ "review:density": '"compact"', "review:progress": '"row 12"' })
    expect(log.mock.calls).toHaveLength(2)
  })
)
