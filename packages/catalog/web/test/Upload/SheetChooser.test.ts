import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { expect, it, onTestFinished, vi } from "vitest"

import { SheetChoice } from "@inventory/catalog-domain/Reading/values/SheetChoice.value"
import { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"
import { SheetChooser } from "@inventory/catalog-web/Upload/SheetChooser.component"
import * as Select from "@inventory/ui/components/select"

it("offers another sheet only when at least two sheets hold rows", () => {
  // A closed select draws only the chosen sheet: the others are read from the choices it is given.
  const select = vi.spyOn(Select, "Select")
  onTestFinished(() => {
    select.mockRestore()
  })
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
  const offered = A.flatMap(select.mock.calls, ([props]) => {
    assertDefined(props.items)
    return props.items
  })
  expect(offered).toContainEqual({ value: "Archive", label: "Archive (hidden) · 1 row" })
  expect(offered).toContainEqual({ value: "Items", label: "Items · 2 rows" })
  expect(offered).not.toContainEqual(expect.objectContaining({ value: "Blank" }))
  expect(markup).not.toContain("Blank")
})
