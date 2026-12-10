import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as MutableList from "effect/MutableList"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import { Facet } from "@beep/table-schema/Facet"
import * as Filter from "@beep/table-schema/FilterBehavior"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { TableKeep } from "@beep/table-schema/TableAddress"
import { TableQuery } from "@beep/table-schema/TableQuery"

import { openingOf } from "@inventory/data-table/HeldTable.rules"
import { addCondition } from "@inventory/data-table/QueryEdit.rules"
import { keptQuery, keptView } from "@inventory/data-table/TableKeep.atoms"
import { facetRequestsOf } from "@inventory/data-table/TableOpening.rules"
import { hideColumn, initialView } from "@inventory/data-table/TableView.rules"

import { everyTypeFacets, everyTypeKeep } from "../EveryType.atoms.ts"
import { everyTypeAround, everyTypeLayout, everyTypeRows, everyTypeTable } from "../EveryType.data.tsx"

describe("the Every type table", () => {
  it("uses the definition's Local default and opens with its own controls, title and pin", () => {
    const registry = AtomRegistry.make()
    const table = Result.getOrThrow(everyTypeTable)
    const binding = openingOf(table)
    const row = everyTypeRows.pipe(Result.getOrThrow, A.head, O.getOrThrow)
    expect(registry.get(everyTypeKeep)).toEqual(TableKeep.cases.Local.make({}))
    registry.dispose()
    expect([binding.titleOf(row), binding.rowKey(row)]).toEqual([row.name, row.id])
    expect(binding.defaultOrder).toEqual([])
    expect(binding.quickFacets).toEqual(["flag"])
    expect(binding.rangeFilters).toEqual(["integer", "decimal", "day"])
    expect(binding.alwaysShown).toEqual(["name"])
    const layout = Result.getOrThrow(everyTypeLayout)
    expect([A.headNonEmpty(layout).property, A.headNonEmpty(layout).pin]).toEqual(["name", "Start"])
    const requests = facetRequestsOf(table)
    expect(A.map(requests, (request) => [request._tag, request.property])).toEqual([
      ["Values", "flag"],
      ["Values", "name"],
      ["Values", "byte"],
      ["Values", "day"],
      ["Values", "tags"],
      ["Bounds", "integer"],
      ["Bounds", "decimal"]
    ])
  })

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
    const rows = Result.getOrThrow(everyTypeRows)
    const blanks = A.map(
      ["flag", "byte", "short", "integer", "long", "float", "double", "decimal", "day", "instant", "size"] as const,
      (name) =>
        A.some(rows, (row) => {
          const value: O.Option<unknown> = row[name]
          return O.isNone(value)
        })
    )
    expect([rows.length, A.every(blanks, (blank) => blank)]).toEqual([40, true])
  })

  // Its tab unmounts the table: what the person set there is still there when they come back.
  it("keeps its query and its view in its own atoms while nothing reads them", () => {
    const pending = MutableList.make<() => void>()
    const registry = AtomRegistry.make({
      scheduleTask: (task) => {
        MutableList.append(pending, task)
        return () => MutableList.remove(pending, task)
      }
    })
    // The table's own atoms, made as the page makes them (the page's view also reads the window's width).
    const everyTypeQuery = keptQuery(everyTypeKeep, { columns: [] }).query
    const layout = Result.getOrThrow(everyTypeLayout)
    const opened = Atom.make(initialView(layout, 1440, everyTypeAround))
    const everyTypeView = keptView(everyTypeKeep, opened, {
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
    A.forEach(MutableList.takeAll(pending), (task) => task())
    expect([registry.get(everyTypeQuery), registry.get(everyTypeView)]).toEqual([filtered, hidden])
    registry.dispose()
  })

  it("lists the Array's elements for its filter's values, with the rows holding each", () => {
    const registry = AtomRegistry.make()
    const facets = registry.get(everyTypeFacets).pipe(AsyncResult.value, O.getOrThrow)
    const tags = A.findFirst(A.filter(facets, Facet.guards.Values), (facet) => facet.property === "tags")
    const rows = Result.getOrThrow(everyTypeRows)
    const holding = (tag: string) => A.filter(rows, (row) => A.contains(row.tags, tag)).length
    expect(O.map(tags, (facet) => A.map(facet.values, (entry) => [entry.value, entry.count]))).toEqual(
      O.some(A.map(["cold", "fragile", "hazmat", "heavy"], (tag) => [tag, holding(tag)]))
    )
  })
})
