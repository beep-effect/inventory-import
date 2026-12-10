import { RegistryContext } from "@effect/atom-react"
import { dual } from "effect/Function"
import * as Hash from "effect/Hash"
import * as O from "effect/Option"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, expect, it, vi } from "vitest"

import { StepsSkeleton } from "@inventory/ui/StepsSkeleton.component"
import { TablePageSkeleton } from "@inventory/ui/TablePageSkeleton.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"
import { someColumns } from "@inventory/ui/TableSkeleton.rules"

vi.hoisted(() => {
  // An event target: ui-sdk listens on the document for how the person is interacting (keyboard or pointer).
  vi.stubGlobal("document", Object.assign(new EventTarget(), { cookie: "" }))
  vi.stubGlobal("window", Object.assign(new EventTarget(), { innerWidth: 1440 }))
})
afterAll(() => vi.unstubAllGlobals())

const h = React.createElement

/** The markup `element` draws in a fresh registry on a window `width` pixels wide, as its length and its hash. */
const drawn: {
  (width: number): (element: React.ReactElement) => ReadonlyArray<number>
  (element: React.ReactElement, width: number): ReadonlyArray<number>
} = dual(2, (element: React.ReactElement, width: number): ReadonlyArray<number> => {
  vi.stubGlobal("window", Object.assign(new EventTarget(), { innerWidth: width }))
  const registry = AtomRegistry.make()
  const markup = ReactDOMServer.renderToStaticMarkup(h(RegistryContext.Provider, { value: registry }, element))
  // Let go of the window's listeners while the window is still there.
  registry.dispose()
  return [markup.length, Hash.string(markup)]
})

const columns = [
  { label: O.some("Name"), width: 200 },
  { label: O.some("Count"), align: "right" as const },
  { label: O.none() }
]

/**
 * Compares markup length and hash for each skeleton at desktop and phone widths. The pair detects changes
 * throughout the rendered placeholder without storing the full markup in the test.
 */
it("draws the table, the table page and the steps skeletons as they were, on a desk and on a phone", () => {
  expect(drawn(h(TableSkeleton, { caption: "Items", columns }), 1440)).toEqual([35201, 457943803])
  expect(drawn(h(TableSkeleton, { caption: "Items", columns, rows: 3 }), 1440)).toEqual([6074, 909289922])
  expect(drawn(h(TableSkeleton, { caption: "Items", columns }), 390)).toEqual([5013, 774157890])
  const page = { title: "People", line: true, action: true, views: 2, caption: "People", columns: someColumns(4) }
  expect(drawn(h(TablePageSkeleton, page), 1440)).toEqual([46430, -1024433218])
  expect(drawn(h(TablePageSkeleton, page), 390)).toEqual([7545, 559867256])
  expect(drawn(h(StepsSkeleton), 1440)).toEqual([0, 5381])
  expect(drawn(h(StepsSkeleton), 390)).toEqual([282, 709353834])
})

it("gives a table whose page has not loaded widths only: 240 first, 120 next, the last the rest", () => {
  expect(someColumns(3)).toEqual([
    { label: O.none(), width: 240 },
    { label: O.none(), width: 120 },
    { label: O.none() }
  ])
})
