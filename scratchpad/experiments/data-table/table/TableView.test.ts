import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"

import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { ColumnLayout } from "./TableView.ts"
import { hideColumn, initialView, shownColumns, shownWidths, steppedAside, toggleColumn } from "./TableView.rules.ts"

const name = PropertyApiName.make

const layout: A.NonEmptyReadonlyArray<ColumnLayout> = [
  ColumnLayout.make({ property: name("sku"), width: O.some(120) }),
  ColumnLayout.make({ property: name("name") }),
  ColumnLayout.make({ property: name("tags"), width: O.some(200), stepsAside: O.some(1) }),
  ColumnLayout.make({ property: name("uom"), width: O.some(100), stepsAside: O.some(2) })
]

describe("the view a table opens with", () => {
  it("shows every column when all fit, and steps aside the lowest place first when they do not", () => {
    expect([
      steppedAside(layout, 1000, 74),
      steppedAside(layout, 600, 74),
      steppedAside(layout, 400, 74)
    ]).toEqual([[], ["tags"], ["tags", "uom"]])
  })

  it("hides the columns stepped aside, in the layout's order", () => {
    const view = initialView(layout, 600, 74)
    expect(A.map(view.columns, (column) => [column.property, column.hidden])).toEqual([
      ["sku", false],
      ["name", false],
      ["tags", true],
      ["uom", false]
    ])
  })
})

describe("changing the view", () => {
  it("hides a column from its heading and shows it again from the view list", () => {
    const view = initialView(layout, 1000, 74)
    const hidden = hideColumn(view, name("sku"))
    expect([
      A.map(shownColumns(hidden), (column) => column.property),
      A.map(shownColumns(pipe(hidden, toggleColumn(name("sku")))), (column) => column.property),
      hideColumn(hidden, name("sku")).columns[0].hidden
    ]).toEqual([["name", "tags", "uom"], ["sku", "name", "tags", "uom"], true])
  })

  it("gives the column with no width the room the others leave, never less than 160", () => {
    expect([shownWidths(initialView(layout, 1000, 74), 1000, 74), shownWidths(initialView(layout, 300, 74), 300, 74)]).toEqual([
      [
        ["sku", 120],
        ["name", 506],
        ["tags", 200],
        ["uom", 100]
      ],
      [
        ["sku", 120],
        ["name", 160]
      ]
    ])
  })
})
