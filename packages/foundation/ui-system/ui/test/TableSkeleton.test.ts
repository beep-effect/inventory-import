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
  vi.stubGlobal("document", { cookie: "" })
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
 * Each skeleton's markup, as its length and hash, captured from `Skeletons.component.tsx` before the skeletons split
 * (ui-grammar step 8), with these same inputs: nothing a person sees may change.
 */
it("draws the table, the table page and the steps skeletons as they were, on a desk and on a phone", () => {
  expect(drawn(h(TableSkeleton, { caption: "Items", columns }), 1440)).toEqual([35401, 1068244183])
  expect(drawn(h(TableSkeleton, { caption: "Items", columns, rows: 3 }), 1440)).toEqual([6106, 974084930])
  expect(drawn(h(TableSkeleton, { caption: "Items", columns }), 390)).toEqual([5013, 774157890])
  const page = { title: "People", line: true, action: true, views: 2, caption: "People", columns: someColumns(4) }
  expect(drawn(h(TablePageSkeleton, page), 1440)).toEqual([46630, -299449070])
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
