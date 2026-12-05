import * as A from "effect/Array"
import * as Str from "effect/String"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { expect, it } from "vitest"

import { ReviewToolbar } from "@inventory/review/Region/ReviewToolbar.component"

const control = (name: string) => React.createElement("button", { "data-control": name })
const slots = {
  search: control("search"),
  views: control("views"),
  history: control("history"),
  tableOptions: control("columns"),
  density: control("density"),
  download: control("download"),
  panels: control("activity"),
  importAction: control("import")
}

const controls = (markup: string) =>
  A.map(A.fromIterable(Str.matchAll(/data-control="([^"]+)"/g)(markup)), (match) => match[1])

it.each([
  { wide: true, order: ["search", "history", "columns", "density", "download", "activity", "views", "import"] },
  { wide: false, order: ["search", "import", "views", "history", "columns", "density", "download", "activity"] }
])("keeps tab order aligned with the toolbar layout (wide=$wide)", ({ wide, order }) => {
  const markup = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ReviewToolbar, { ...slots, wide, loading: false, readOnly: false })
  )
  expect(controls(markup)).toEqual(order)
  expect(A.fromIterable(Str.matchAll(/data-slot="separator"/g)(markup))).toHaveLength(2)
})

it.each([true, false])("keeps the history and density controls available while rows load (wide=%s)", (wide) => {
  const markup = ReactDOMServer.renderToStaticMarkup(
    React.createElement(ReviewToolbar, { ...slots, wide, loading: true, readOnly: true, importAction: null })
  )
  expect(controls(markup)).toEqual(["history", "density", "activity"])
  expect(A.fromIterable(Str.matchAll(/data-slot="skeleton"/g)(markup))).toHaveLength(2)
  expect(A.fromIterable(Str.matchAll(/data-slot="separator"/g)(markup))).toHaveLength(1)
})
