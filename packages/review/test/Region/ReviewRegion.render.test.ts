import { RegistryContext } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, expect, it, onTestFinished, vi } from "vitest"

import { emptyState } from "@inventory/review/Draft/DraftStart.rules"
import { ReviewRegion } from "@inventory/review/Region/ReviewRegion.component"
import { LoadState, RegionMode } from "@inventory/review/Region/ReviewRegion.rules"
import { TooltipProvider } from "@inventory/ui/components/tooltip"

vi.hoisted(() => {
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1600, location: new URL("https://example.test/review") })
  )
  vi.stubGlobal("document", Object.assign(new EventTarget(), { cookie: "" }))
})
vi.mock("sonner", () => ({ toast: vi.fn() }))
afterAll(() => vi.unstubAllGlobals())

const h = React.createElement
const draw = (load: LoadState) => {
  const registry = AtomRegistry.make()
  onTestFinished(() => registry.dispose())
  const decisions = Atom.make(emptyState)
  const region = h(ReviewRegion, {
    title: "Order lines",
    noun: ["line", "lines"],
    columns: Atom.make([]),
    rows: Atom.make([]),
    decisions,
    keepState: decisions,
    problemKinds: Atom.make([]),
    summary: [],
    mode: RegionMode.Embedded(),
    load
  })
  return ReactDOMServer.renderToStaticMarkup(
    h(RegistryContext.Provider, { value: registry }, h(TooltipProvider, null, region))
  )
}

it("shows the embedded title and loading placeholders until its rows arrive", () => {
  const markup = draw(LoadState.Loading())
  expect(markup).toMatch(/<h2[^>]*>Order lines<\/h2>/)
  expect(markup).toContain('data-slot="skeleton"')
  expect(markup).not.toContain("data-import-button")
})

it("replaces the grid with the caller's failure message and retry action", () => {
  const markup = draw(LoadState.Failed({ error: "The order could not be read.", onRetry: O.some(vi.fn()) }))
  expect(markup).toContain("The order could not be read.")
  expect(markup).toContain("Try again")
  expect(markup).not.toContain('data-slot="skeleton"')
})
