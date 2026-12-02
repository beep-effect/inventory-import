/**
 * A browser that refuses even to hand over its storage (some private windows) keeps nothing for the review, and that
 * is no error on the screen. The rule that would hurt if wrong: the row height and each import's saved progress would
 * fail to read, and the review region with them; here each is its default, and a choice is held for the visit.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { throwInTest } from "@beep/test-throw"

import { kept } from "@inventory/review/Kept/Kept.atoms"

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
