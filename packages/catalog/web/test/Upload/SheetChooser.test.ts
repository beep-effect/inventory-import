import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { expect, it } from "vitest"

import { SheetChoice } from "@inventory/catalog-domain/Reading/values/SheetChoice.value"
import { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"
import { SheetChooser } from "@inventory/catalog-web/Upload/SheetChooser.component"

it("offers another sheet only when at least two sheets hold rows", () => {
  const chosen = SheetChoice.make({
    name: "Items",
    position: 1,
    sheetCount: 3,
    reason: "MostData",
    explanation: "Items has the most rows."
  })
  const items = SheetSummary.make({ name: "Items", position: 1, visibility: "visible", rowCount: 2 })
  const blank = SheetSummary.make({ name: "Blank", position: 2, visibility: "visible", rowCount: 0 })
  const other = SheetSummary.make({ name: "Archive", position: 3, visibility: "hidden", rowCount: 1 })
  const draw = (sheets: ReadonlyArray<SheetSummary>) =>
    ReactDOMServer.renderToStaticMarkup(React.createElement(SheetChooser, { sheets, chosen, onChoose: () => {} }))

  expect(draw([items, blank])).toBe("")
  const markup = draw([items, blank, other])
  expect(markup).toContain("Sheet 1 of 3: Items")
  expect(markup).toContain("Items has the most rows.")
  expect(markup).toContain("Archive (hidden) · 1 row")
  expect(markup).not.toContain("Blank")
})
