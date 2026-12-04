import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { everyTypeFacets } from "./EveryType.atoms.ts"
import { Facet } from "./table/Facet.ts"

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

  it("lists the Array's elements for its filter's values, with the rows holding each", () => {
    const registry = AtomRegistry.make()
    const facets = AsyncResult.getOrElse(registry.get(everyTypeFacets), (): ReadonlyArray<Facet> => [])
    const tags = A.findFirst(A.filter(facets, Facet.guards.Values), (facet) => facet.property === "tags")
    const rows = Result.getOrElse(everyTypeRows, () => [])
    const holding = (tag: string) => A.filter(rows, (row) => A.contains(row.tags, tag)).length
    expect(O.map(tags, (facet) => A.map(facet.values, (entry) => [entry.value, entry.count]))).toEqual(
      O.some(A.map(["cold", "fragile", "hazmat", "heavy"], (tag) => [tag, holding(tag)]))
    )
  })
})
