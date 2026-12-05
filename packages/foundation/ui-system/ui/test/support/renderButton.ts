/**
 * Mount a button in an isolated document so a hook example can press it and observe its scheduled work.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"

import { JSDOM } from "jsdom"
import * as React from "react"
import { assert, onTestFinished, vi } from "vitest"

/** Presses the mounted component’s button. The example owns the document until its test finishes. */
export const renderButton = Effect.fnUntraced(function* (Button: React.ComponentType): Effect.fn.Return<() => void> {
  const dom = new JSDOM("<main></main>", { url: "https://example.test/" })
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true)
  vi.stubGlobal("window", dom.window)
  vi.stubGlobal("document", dom.window.document)
  const { createRoot } = yield* Effect.promise(() => import("react-dom/client"))
  const root = createRoot(dom.window.document.body)
  const act = (action: () => void) => Effect.promise(() => React.act(() => Effect.runPromise(Effect.sync(action))))
  const release = Effect.sync(() => {
    vi.unstubAllGlobals()
    dom.window.close()
  })
  onTestFinished(() => Effect.runPromise(act(() => root.unmount()).pipe(Effect.ensuring(release))))
  yield* act(() => root.render(React.createElement(Button)))
  const button = dom.window.document.querySelector("button")
  assert.isNotNull(button, "The example must render a button")
  return () => button.click()
})
