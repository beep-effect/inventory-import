import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as O from "effect/Option"

import { PropertyApiName } from "@beep/table-schema/Identifier"
import { ColumnLayout, ColumnView, TableView } from "@beep/table-schema/TableView"

import {
  heldInRoom,
  hideColumn,
  initialView,
  moveColumn,
  resizeInRoom,
  shownColumns,
  shownLayout,
  shownWidths,
  steppedAside,
  toggleColumn,
  widthRange
} from "@inventory/data-table/TableView.rules"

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

  it("never releases or names a hidden held column when pins are let go", () => {
    const base = TableView.make({
      columns: [
        ColumnView.make({ property: name("name"), width: O.some(280), pin: "Start" }),
        ColumnView.make({ property: name("email"), width: O.some(280), pin: "Start" }),
        ColumnView.make({ property: name("role"), width: O.some(260) }),
        ColumnView.make({ property: name("joined"), width: O.some(190) })
      ]
    })
    const hiddenEmail = hideColumn(base, name("email"))
    const result = heldInRoom(hiddenEmail, base, 500)
    expect(result.released).toEqual(["name"])
    expect(A.map(result.view.columns, (column) => [column.property, column.hidden, column.pin])).toEqual([
      ["name", false, "None"],
      ["email", true, "Start"],
      ["role", false, "None"],
      ["joined", false, "None"]
    ])
  })

  it("sizes a let-go column against the drawn range while preserving its stored pin", () => {
    const base = TableView.make({
      columns: [
        ColumnView.make({ property: name("name"), width: O.some(800), pin: "Start" }),
        ColumnView.make({ property: name("role"), width: O.some(260) })
      ]
    })
    const drawn = heldInRoom(base, base, 900).view
    expect(widthRange(drawn, name("name"), 900)).toEqual([48, 800])
    const resized = resizeInRoom(base, base, name("name"), 792, 900)
    expect(A.map(resized.columns, (column) => [column.property, column.width, column.pin])).toEqual([
      ["name", O.some(792), "Start"],
      ["role", O.some(260), "None"]
    ])
  })
})

describe("moving columns across hidden ones", () => {
  it("moves right past the next shown column without reordering hidden columns relative to it", () => {
    const view = TableView.make({
      columns: [
        ColumnView.make({ property: name("a") }),
        ColumnView.make({ property: name("b"), hidden: true }),
        ColumnView.make({ property: name("c") }),
        ColumnView.make({ property: name("d") })
      ]
    })
    const movedRight = moveColumn(view, view, name("a"), "Right")
    const movedLeft = O.flatMap(movedRight, (next) => moveColumn(next, view, name("a"), "Left"))
    expect([
      O.map(movedRight, (next) => A.map(next.columns, (column) => column.property)),
      O.map(movedLeft, (next) => A.map(next.columns, (column) => column.property))
    ]).toEqual([O.some(["b", "c", "a", "d"]), O.some(["b", "a", "c", "d"])])
  })
})
