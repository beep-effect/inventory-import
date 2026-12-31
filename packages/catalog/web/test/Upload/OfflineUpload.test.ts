/**
 * The file choice of the offline import, drawn in a browser's document: when its button takes the keyboard's focus,
 * and what a screen reader is told of a chosen file.
 *
 * @packageDocumentation
 */

// @vitest-environment jsdom
import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import * as React from "react"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"
import { afterAll, vi } from "vitest"

import { OfflineUpload } from "@inventory/catalog-web/Upload/OfflineUpload.screen"

import { textFile } from "../support/files.ts"

vi.hoisted(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    }
  )
  vi.stubGlobal("matchMedia", () => Object.assign(new EventTarget(), { matches: false }))
})
afterAll(() => vi.unstubAllGlobals())

interface Drawn {
  readonly draw: (input: { readonly busy: boolean; readonly focused: boolean }) => void
  readonly chosen: ReadonlyArray<string>
  readonly arrivals: ReadonlyArray<string>
  readonly refusals: ReadonlyArray<string>
}

const drawn = Effect.gen(function* (): Effect.gen.Return<Drawn, never, Scope.Scope> {
  const root = ReactDOMClient.createRoot(document.body.appendChild(document.createElement("div")))
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      ReactDOM.flushSync(() => root.unmount())
      document.body.replaceChildren()
    })
  )
  const chosen: Array<string> = []
  const arrivals: Array<string> = []
  const refusals: Array<string> = []
  const draw: Drawn["draw"] = ({ busy, focused }) =>
    ReactDOM.flushSync(() =>
      root.render(
        React.createElement(OfflineUpload, {
          busy,
          focused,
          editable: true,
          note: O.none(),
          choose: ({ name }) => chosen.push(name),
          onProblem: (problem) => refusals.push(problem),
          onFocused: () => arrivals.push("arrived")
        })
      )
    )
  return { draw, chosen, arrivals, refusals }
})

const focusedText = () => O.map(O.fromNullishOr(document.activeElement), (element) => element.textContent)
const isOnButton = () => O.contains(focusedText(), "Choose file")
const leave = () => {
  assertTrue(document.activeElement instanceof HTMLElement)
  document.activeElement.blur()
}
const picks = (file: File) => {
  const input = document.querySelector("input[type=file]")
  assertTrue(input instanceof HTMLInputElement)
  Object.defineProperty(input, "files", { configurable: true, value: [file] })
  ReactDOM.flushSync(() => input.dispatchEvent(new Event("change", { bubbles: true })))
}
const liveText = () => document.body.textContent

// Breaks when the focus is not given back to the button that replaces the one that had it, or is taken from a field the
// person went to meanwhile.
it.effect(
  "gives the focus back after the page was busy, unless something else has it",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { draw } = yield* drawn
    draw({ busy: false, focused: true })
    draw({ busy: false, focused: false })
    draw({ busy: true, focused: false })
    expect(isOnButton()).toBe(false)
    draw({ busy: false, focused: false })
    expect(isOnButton()).toBe(true)
    const field = document.body.appendChild(document.createElement("input"))
    draw({ busy: true, focused: false })
    field.focus()
    draw({ busy: false, focused: false })
    expect(document.activeElement).toBe(field)
  })
)

// Breaks when the button appears anew as the wish for the focus ends, or takes the focus again after the page was busy.
it.effect(
  "takes the focus once it can, and keeps it when the page hears that it arrived",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { arrivals, draw } = yield* drawn
    draw({ busy: true, focused: true })
    expect([isOnButton(), arrivals.length]).toEqual([false, 0])
    draw({ busy: false, focused: true })
    expect([isOnButton(), arrivals.length]).toEqual([true, 1])
    draw({ busy: false, focused: false })
    expect(isOnButton()).toBe(true)
    leave()
    draw({ busy: true, focused: false })
    draw({ busy: false, focused: false })
    expect([isOnButton(), arrivals.length]).toEqual([false, 1])
  })
)

// Breaks when the file is called accepted as it is chosen: the words would stand beside the refusal of its rows.
it.effect(
  "calls no chosen file accepted, and says when one is turned away",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    // The page speaks a moment after the choice, by a timer.
    yield* Effect.acquireRelease(
      Effect.sync(() => vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })),
      () => Effect.sync(() => vi.useRealTimers())
    )
    const { chosen, draw, refusals } = yield* drawn
    draw({ busy: false, focused: false })
    picks(textFile("SKU,Item\nA-1,Bolt\n"))
    yield* Effect.promise(() => vi.waitFor(() => expect(chosen).toHaveLength(1)))
    vi.runAllTimers()
    expect(liveText()).not.toMatch(/accepted/u)
    picks(new File(["x"], "photo.png", { type: "image/png" }))
    yield* Effect.promise(() => vi.waitFor(() => expect(refusals).toHaveLength(1)))
    vi.runAllTimers()
    expect(liveText()).toContain("File not accepted.")
  })
)
