import { RegistryContext } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { expect, it, onTestFinished, vi } from "vitest"

import { ReaderScope } from "@inventory/review/Region/RegionReader.atoms"
import { ReviewFiltersEmpty, ReviewFiltersTabs } from "@inventory/review/Region/ReviewFilters.component"
import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"

const h = React.createElement
const draw = (element: React.ReactElement) => {
  const registry = AtomRegistry.make()
  onTestFinished(() => registry.dispose())
  return ReactDOMServer.renderToStaticMarkup(
    h(RegistryContext.Provider, { value: registry }, h(ReaderScope.Provider, null, element))
  )
}

it.each([true, false])("keeps the selected empty view and the populated optional views (narrow=%s)", (narrow) => {
  const body = draw(
    h(ReviewFiltersTabs, {
      filter: "Out",
      counts: { needs: 0, cannot: 0, ready: 2, out: 0, stored: 3, total: 5 },
      words: defaultReviewWords,
      narrow,
      chooseFilter: vi.fn()
    })
  )
  expect(body).toContain(defaultReviewWords.out)
  expect(body).toContain(defaultReviewWords.stored)
  expect(body).not.toContain(defaultReviewWords.cannot)
  expect(body).toContain(defaultReviewWords.needs)
})

it.each([
  { search: "", needs: 2, message: "Nothing left under Sizes.", action: "Next problem" },
  { search: "", needs: 0, message: "Nothing left to decide.", action: "Show all 3" },
  { search: "box", needs: 2, message: "No lines here.", action: "Show all 3" }
])("explains an empty view with $needs decisions and search '$search'", ({ search, needs, message, action }) => {
  const body = draw(
    h(ReviewFiltersEmpty, {
      hasRows: true,
      filter: "Needs",
      search,
      counts: { needs, total: 3 },
      activeLabel: O.some("Sizes"),
      noun: "lines",
      emptyAction: null,
      next: vi.fn(),
      showAll: vi.fn()
    })
  )
  expect(body).toContain(message)
  expect(body).toContain(action)
})

it("offers the next step supplied by the caller for a file with no rows", () => {
  const body = draw(
    h(ReviewFiltersEmpty, {
      hasRows: false,
      filter: "All",
      search: "",
      counts: { needs: 0, total: 0 },
      activeLabel: O.none(),
      noun: "lines",
      emptyAction: h("button", null, "Choose another file"),
      next: vi.fn(),
      showAll: vi.fn()
    })
  )
  expect(body).toContain("No rows in this file")
  expect(body).toContain("Choose another file")
  expect(body).not.toContain("Show all")
})
