import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { everyTypeRows, everyTypeTable } from "./EveryType.data.tsx"

describe("the Every type table", () => {
  it("derives one column of each of the thirteen data types", () => {
    const types = Result.map(everyTypeTable, (table) =>
      A.map(table.columns, (column) => [column.label, column.property.definition.dataType.type] as const)
    )
    expect(types).toEqual(
      Result.succeed([
        ["String", "String"],
        ["Boolean", "Boolean"],
        ["Byte", "Byte"],
        ["Short", "Short"],
        ["Integer", "Integer"],
        ["Long", "Long"],
        ["Float", "Float"],
        ["Double", "Double"],
        ["Decimal", "Decimal"],
        ["Date", "Date"],
        ["Timestamp", "Timestamp"],
        ["Array", "Array"],
        ["Struct", "Struct"]
      ])
    )
  })

  it("holds 40 rows, every optional column blank on some", () => {
    const rows = Result.getOrElse(everyTypeRows, () => [])
    const blanks = A.map(["flag", "byte", "short", "integer", "long", "float", "double", "decimal", "day", "instant", "size"] as const, (name) =>
      A.some(rows, (row) => {
        const value: O.Option<unknown> = row[name]
        return O.isNone(value)
      })
    )
    expect([rows.length, A.every(blanks, (blank) => blank)]).toEqual([40, true])
  })
})
