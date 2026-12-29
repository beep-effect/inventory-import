import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { afterAll, vi } from "vitest"

import { LineGroup } from "@inventory/catalog-web/Draft/values/LineGroup.value"
import { AboveReview } from "@inventory/catalog-web/Review/AboveReview.component"
import { NotSavedYet } from "@inventory/catalog-web/Review/NotSavedYet.component"
import { ReviewLinesGroup } from "@inventory/catalog-web/Review/ReviewLines.component"

import { importId } from "../support/catalog.ts"

vi.hoisted(() => {
  vi.stubGlobal("document", Object.assign(new EventTarget(), { cookie: "" }))
  vi.stubGlobal(
    "window",
    Object.assign(new EventTarget(), { innerWidth: 1440, location: { pathname: "/", search: "" } })
  )
})
const toastModule = vi.hoisted(() => ({
  toast: Object.assign(
    vi.fn(() => "1"),
    {
      success: vi.fn(() => "1"),
      info: vi.fn(() => "1"),
      warning: vi.fn(() => "1"),
      error: vi.fn(() => "1"),
      loading: vi.fn(() => "1"),
      promise: vi.fn(() => "1"),
      update: vi.fn(() => true),
      dismiss: vi.fn()
    }
  ),
  Toaster: () => null
}))
vi.mock("@inventory/ui/components/toast", () => toastModule)
// The client's own toasts (`Toast.browser.ts`) come from ui-sdk's module: they reach the same stub.
vi.mock("@ui-sdk/react/toast", () => ({ toast: toastModule.toast }))
afterAll(() => vi.unstubAllGlobals())

it("shows the first ten waiting rows, the remaining count and the save notice above the review", () => {
  const registry = AtomRegistry.make()
  const group = LineGroup.make({
    asked: "Since",
    all: [],
    lines: A.makeBy(11, (index) => ({ rowId: String(index), text: `Waiting row ${index + 1}`, actions: [] }))
  })
  const lines = React.createElement(
    React.Fragment,
    {},
    React.createElement(ReviewLinesGroup, {
      id: importId,
      group,
      onSettle: () => undefined
    }),
    React.createElement(NotSavedYet, { id: importId, rows: 1, onSaveAgain: () => undefined })
  )
  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(
      RegistryContext,
      { value: registry },
      React.createElement(AboveReview, { lines, children: "Reviewed items" })
    )
  )
  registry.dispose()
  expect(html).toMatch(/Waiting row 10<.*Show 1 more row.*1 decision is not saved yet.*Save again.*Reviewed items/)
  expect(html).not.toContain("Waiting row 11")
})
