/**
 * Mount a button in an isolated document so a hook example can press it and observe its scheduled work.
 *
 * @packageDocumentation
 */
import { JSDOM } from "jsdom"
import * as React from "react"
import { flushSync } from "react-dom"
import { assert, onTestFinished, vi } from "vitest"

/** Presses the mounted component’s button. The example owns the document until its test finishes. */
export const renderButton = async (Button: React.ComponentType) => {
  const dom = new JSDOM("<main></main>", { url: "https://example.test/" })
  vi.stubGlobal("window", dom.window)
  vi.stubGlobal("document", dom.window.document)
  const { createRoot } = await import("react-dom/client")
  const root = createRoot(dom.window.document.body)
  onTestFinished(() => {
    root.unmount()
    vi.unstubAllGlobals()
    dom.window.close()
  })
  flushSync(() => root.render(React.createElement(Button)))
  const button = dom.window.document.querySelector("button")
  assert.isNotNull(button, "The example must render a button")
  return () => button.click()
}
