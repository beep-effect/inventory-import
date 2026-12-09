import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"

import { PropertyApiName } from "../../core/Identifier/Identifier.model.ts"
import {
  hideColumn,
  initialView,
  shownColumns,
  shownLayout,
  shownWidths,
  steppedAside,
  toggleColumn
} from "../../table/TableView.rules.ts"
import { ColumnLayout } from "../../table/TableView.ts"

const name = PropertyApiName.make

const layout: A.NonEmptyReadonlyArray<ColumnLayout> = [
  ColumnLayout.make({ property: name("sku"), width: O.some(120) }),
  ColumnLayout.make({ property: name("name") }),
  ColumnLayout.make({ property: name("tags"), width: O.some(200), stepsAside: O.some(1) }),
  ColumnLayout.make({ property: name("uom"), width: O.some(100), stepsAside: O.some(2) })
]

describe("the view a table opens with", () => {
  it("shows every column when all fit, and steps aside the lowest place first when they do not", () => {
    expect([steppedAside(layout, 1000, 74), steppedAside(layout, 600, 74), steppedAside(layout, 400, 74)]).toEqual([
      [],
      ["tags"],
      ["tags", "uom"]
    ])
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
    expect([
      shownWidths(initialView(layout, 1000, 74), 1000, 74),
      shownWidths(initialView(layout, 300, 74), 300, 74)
    ]).toEqual([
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

describe("pinned columns", () => {
  const pinned: A.NonEmptyReadonlyArray<ColumnLayout> = [
    ColumnLayout.make({ property: name("sku"), width: O.some(120) }),
    ColumnLayout.make({ property: name("name"), width: O.some(200), pin: "Start" }),
    ColumnLayout.make({ property: name("uom"), width: O.some(100), pin: "End" }),
    ColumnLayout.make({ property: name("tags"), width: O.some(90), pin: "Start" }),
    ColumnLayout.make({ property: name("edit"), width: O.some(48), pin: "End" })
  ]

  it("lays the held columns out first and last, each sticking after the held widths before it", () => {
    expect(
      A.map(shownLayout(initialView(pinned, 2000, 74), 2000, 74), (column) => [
        column.property,
        column.pin,
        column.offset
      ])
    ).toEqual([
      ["name", "Start", 0],
      ["tags", "Start", 200],
      ["sku", "None", 0],
      ["uom", "End", 48],
      ["edit", "End", 0]
    ])
  })

  it("leaves a hidden held column out of the offsets", () => {
    const view = hideColumn(initialView(pinned, 2000, 74), name("name"))
    expect(A.map(shownLayout(view, 2000, 74), (column) => [column.property, column.offset])).toEqual([
      ["tags", 0],
      ["sku", 0],
      ["uom", 48],
      ["edit", 0]
    ])
  })
})
