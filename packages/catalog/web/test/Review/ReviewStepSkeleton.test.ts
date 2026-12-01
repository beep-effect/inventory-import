import { RegistryContext } from "@effect/atom-react"
import { dual } from "effect/Function"
import * as Hash from "effect/Hash"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, expect, it, vi } from "vitest"

import { ReviewStepSkeleton } from "@inventory/catalog-web/Review/ReviewStepSkeleton.component"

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

/**
 * The markup, as its length and hash, captured from the kit's `ReviewSkeleton` before it left the kit (ui-grammar
 * step 8), with these same inputs: the title row, the 'Rows of the file' grid of 10 columns and 20 rows on a desk, the
 * queue on a phone.
 */
it("draws the review step's skeleton as the kit drew it, on a desk and on a phone, with and without a title", () => {
  expect(drawn(h(ReviewStepSkeleton, {}), 1440)).toEqual([124096, -487348290])
  expect(drawn(h(ReviewStepSkeleton, { title: "Review items_messy.csv" }), 1440)).toEqual([124112, -567953712])
  expect(drawn(h(ReviewStepSkeleton, {}), 390)).toEqual([1243, 165089309])
  expect(drawn(h(ReviewStepSkeleton, { title: "Review items_messy.csv" }), 390)).toEqual([1259, -801894285])
})
