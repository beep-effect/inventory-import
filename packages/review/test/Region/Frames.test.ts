/**
 * A frame asked for by an atom runs a frame later while the atom lives, and is cancelled when it is let go (answer
 * 14): a focus move or a redraw queued before a region unmounts never runs on the page it left.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { vi } from "vitest"

import { ownedFrames } from "@inventory/review/Region/Frames.browser"

describe("frames owned by an atom (answer 14)", () => {
  it.effect(
    "runs a frame while its owner lives, and cancels one still queued when the owner is let go",
    Effect.fnUntraced(
      function* (): Effect.fn.Return<void> {
        const queued: Array<() => void> = []
        const cancelled: Array<number> = []
        vi.stubGlobal("requestAnimationFrame", (run: () => void) => queued.push(run))
        vi.stubGlobal("cancelAnimationFrame", (handle: number) => cancelled.push(handle))
        const ran: Array<string> = []
        const owner = Atom.readable((get) => ownedFrames(get))
        const registry = AtomRegistry.make()
        registry.mount(owner)
        const frame = registry.get(owner)
        frame(() => ran.push("first"))
        const first = queued[0]
        assertDefined(first)
        first()
        expect(ran).toEqual(["first"])

        frame(() => ran.push("second"))
        registry.dispose()
        // The second frame's handle is 2: the stand-in answers each frame with the queue's length.
        expect(cancelled).toEqual([2])
        const second = queued[1]
        assertDefined(second)
        second()
        expect(ran).toEqual(["first"])
        frame(() => ran.push("third"))
        expect(queued).toHaveLength(2)
        yield* Effect.void
      },
      Effect.ensuring(Effect.sync(() => vi.unstubAllGlobals()))
    )
  )
})
