import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { everyTypeFacets, everyTypeKeep } from "./EveryType.atoms.ts"
import * as Filter from "./core/Filter/index.ts"
import { PropertyApiName } from "./core/Identifier/Identifier.model.ts"
import { Facet } from "./table/Facet.ts"
import { addCondition } from "./table/QueryEdit.rules.ts"
import { TableQuery } from "./table/TableQuery.ts"
import { keptQuery, keptView } from "./table/TableKeep.atoms.ts"
import { hideColumn, initialView } from "./table/TableView.rules.ts"

import { everyTypeAround, everyTypeLayout, everyTypeRows, everyTypeTable } from "./EveryType.data.tsx"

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

  // Its tab unmounts the table: what the person set there is still there when they come back.
  it.live(
    "keeps its query and its view in its own atoms while nothing reads them",
    Effect.fnUntraced(function* () {
      const registry = AtomRegistry.make()
      // The table's own atoms, made as the page makes them (the page's view also reads the window's width).
      const everyTypeQuery = keptQuery(everyTypeKeep, { columns: [] }).query
      const everyTypeView = keptView(everyTypeKeep, Atom.make(initialView(everyTypeLayout, 1440, everyTypeAround)), {
        formats: [],
        totals: [],
        groupable: []
      }).view
      const filtered = addCondition(TableQuery.empty, Filter.isNull("flag"))
      const unmountQuery = registry.mount(everyTypeQuery)
      const unmountView = registry.mount(everyTypeView)
      registry.set(everyTypeQuery, filtered)
      const hidden = hideColumn(registry.get(everyTypeView), PropertyApiName.make("byte"))
      registry.set(everyTypeView, hidden)
      unmountQuery()
      unmountView()
      // The registry lets go of an atom nothing reads once the page's other work has run.
      yield* Effect.sleep("20 millis")
      expect([registry.get(everyTypeQuery), registry.get(everyTypeView)]).toEqual([filtered, hidden])
    })
  )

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
