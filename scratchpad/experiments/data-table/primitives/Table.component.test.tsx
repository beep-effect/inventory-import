import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as Str from "effect/String"

import * as ReactDOMServer from "react-dom/server"

import { floorKit } from "../kit/ExperimentKit.data.ts"
import { Metadata } from "../table/Metadata.ts"
import { Table } from "../table/Table.ts"
import * as Grid from "./Table.component.tsx"

// A table known only at run time, so a test can hand it raw values: a key, a required count and an optional note.
const stock = Metadata.fromSpec({
  apiName: "StockCount",
  primaryKey: "bin",
  titleProperty: "bin",
  properties: {
    bin: { dataType: "String", presence: "Required" },
    counted: { dataType: "Integer", presence: "Required" },
    note: { dataType: "String", presence: "Optional" }
  }
})
const table = Table.fromMetadata(stock.objectType, floorKit)

const rows = [
  { bin: "A-1", counted: 3911, note: "Top shelf" },
  { bin: "A-2", counted: "twelve" },
  { bin: "A-3" }
]

const html = ReactDOMServer.renderToStaticMarkup(<Grid.Grid table={table} rows={rows} />)

// The opening tag and text of each cell of a body row, in order.
const cellsOf = (row: string): ReadonlyArray<string> => pipe(Str.split(row, "<td"), A.drop(1))
const bodyRows = pipe(Str.split(html, "<tbody")[1] ?? "", Str.split("<tr"), A.drop(1), A.map(cellsOf))

describe("the grid, as the browser receives it", () => {
  it("draws a heading per column, a number's on the right", () => {
    expect(html).toMatch(/<th[^>]*>Bin<\/th>/)
    expect(html).toMatch(/<th[^>]*text-right[^>]*>Counted<\/th>/)
  })

  it("draws one row per row, keyed and in order", () => {
    expect(bodyRows).toHaveLength(3)
  })

  it("draws the title in semibold and a number on the right in figures that line up", () => {
    const [bin, counted] = bodyRows[0] ?? []
    expect(bin).toMatch(/font-semibold[^>]*>A-1</)
    expect(counted).toMatch(/text-right tabular-nums[^>]*>3,911</)
  })

  it("tints a value of the wrong type red and says what the column expected", () => {
    const counted = bodyRows[1]?.[1] ?? ""
    expect(counted).toMatch(/bg-danger text-danger-foreground/)
    expect(counted).toContain("Not a whole number")
  })

  it("tints a missing required value red with its reason, and greys a missing optional one as Not set", () => {
    const [, counted, note] = bodyRows[2] ?? []
    expect(counted).toMatch(/bg-danger text-danger-foreground/)
    expect(counted).toContain("Missing, and it is required")
    expect(note).not.toMatch(/bg-danger/)
    expect(note).toContain("Not set")
  })
})
