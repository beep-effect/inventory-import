import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as TestSchema from "effect/testing/TestSchema"

import type { ConditionOperator } from "@beep/table-schema/Condition"
import { FacetChoice } from "@beep/table-schema/Facet"
import * as Filter from "@beep/table-schema/FilterBehavior"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { TableQuery } from "@beep/table-schema/TableQuery"

import {
  draftOf,
  menuFields,
  menuJoin,
  menuRows,
  queryOfRows,
  replaceRow,
  rowFrom,
  textsFor
} from "@inventory/data-table/FilterMenu.rules"
import { conditionsOf, joinOf, setFacet } from "@inventory/data-table/QueryEdit.rules"
import type { RowDraft } from "@inventory/data-table/values/FilterMenuState.value"
import { FilterMenuRow, RowKey } from "@inventory/data-table/values/FilterMenuState.value"

import { itemsTable } from "../../DataTable.data.tsx"

const table = Result.getOrThrow(itemsTable)
const name = (text: string) => PropertyApiName.make(text)
const column = (property: string) =>
  O.getOrThrow(A.findFirst(table.columns, (found) => found.property.name === property))

const draft: {
  (operator: ConditionOperator, texts: ReadonlyArray<string>): (property: string) => RowDraft
  (property: string, operator: ConditionOperator, texts: ReadonlyArray<string>): RowDraft
} = dual(3, (property: string, operator: ConditionOperator, texts: ReadonlyArray<string>) => ({
  property: name(property),
  operator,
  texts
}))

const row: {
  (property: string, operator: ConditionOperator, texts: ReadonlyArray<string>): (key: string) => FilterMenuRow
  (key: string, property: string, operator: ConditionOperator, texts: ReadonlyArray<string>): FilterMenuRow
} = dual(4, (key: string, property: string, operator: ConditionOperator, texts: ReadonlyArray<string>) =>
  rowFrom(column(property), key, draft(property, operator, texts))
)

describe("a filter menu row as a schema", () => {
  it.each([
    ["RowKey", RowKey],
    ["FilterMenuRow", FilterMenuRow]
  ] as const)("%s generates only valid values", (_name, schema) => {
    new TestSchema.Asserts(schema).arbitrary().verifyGeneration({ runs: 30 })
  })

  it.effect("encodes and decodes a row back to itself", () =>
    new TestSchema.Asserts(FilterMenuRow).verifyRoundTripEffect({ runs: 30 })
  )
})

describe("a row made from what the person chose", () => {
  it("is applied once its value is read, and still being written before", () => {
    expect([
      FilterMenuRow.guards.Applied(row("a", "name", "Contains", [])),
      FilterMenuRow.guards.Applied(row("a", "name", "Contains", ["  "])),
      FilterMenuRow.guards.Applied(row("a", "name", "Contains", ["steel"])),
      FilterMenuRow.guards.Applied(row("a", "quantityOnHand", "Lte", ["21.5"])),
      FilterMenuRow.guards.Applied(row("a", "quantityOnHand", "Between", ["10", ""])),
      FilterMenuRow.guards.Applied(row("a", "quantityOnHand", "Between", ["10", "500"])),
      FilterMenuRow.guards.Applied(row("a", "category", "IsAnyOf", [])),
      FilterMenuRow.guards.Applied(row("a", "category", "IsAnyOf", ["Supplies"])),
      FilterMenuRow.guards.Applied(row("a", "firstReceivedOn", "IsNotSet", [])),
      FilterMenuRow.guards.Applied(row("a", "lotTracked", "Is", ["true"])),
      FilterMenuRow.guards.Applied(row("a", "firstReceivedOn", "Is", ["2024-01-03"]))
    ]).toEqual([false, false, true, false, false, true, false, true, true, true, true])
  })

  it("reads back as the field, the comparison and the text it was made from", () => {
    const made = [
      draft("name", "Contains", ["steel"]),
      draft("quantityOnHand", "Between", ["10", "500"]),
      draft("category", "IsAnyOf", ["Supplies", "Packaging"]),
      draft("tags", "HasAllOf", ["fragile", "hazmat"]),
      draft("firstReceivedOn", "IsSet", []),
      draft("name", "Contains", [])
    ]
    expect(A.map(made, (each) => draftOf(rowFrom(column(each.property), "k", each)))).toEqual(A.map(made, O.some))
  })

  it("keeps the text today's does when the comparison changes", () => {
    expect([
      textsFor(["steel"], "IsNotSet"),
      textsFor(["10"], "Between"),
      textsFor(["10", "500"], "Lte"),
      textsFor(["", "500"], "Lte"),
      textsFor(["Supplies", ""], "IsAnyOf")
    ]).toEqual([[], ["10", ""], ["10"], ["500"], ["Supplies"]])
  })
})

describe("the rows over the query", () => {
  const steel = row("a", "name", "Contains", ["steel"])
  const pending = row("b", "quantityOnHand", "Lte", [])
  const supplies = row("c", "category", "IsAnyOf", ["Supplies"])

  it("writes only the applied rows, in their order, under the join", () => {
    const query = queryOfRows(TableQuery.empty, [steel, pending, supplies], "Or")
    expect([conditionsOf(query).length, joinOf(query)]).toEqual([2, "Or"])
    expect(conditionsOf(query)).toEqual([Filter.containsText("name", "steel"), Filter.oneOf("category", ["Supplies"])])
  })

  it("shows the rows it held, under their keys, while they pair with the query's conditions", () => {
    const held = [steel, pending, supplies]
    const query = queryOfRows(TableQuery.empty, held, "And")
    expect(menuRows(held, query)).toEqual(held)
    // A drag: the pending row first, the applied ones swapped.
    const dragged = [pending, supplies, steel]
    const next = queryOfRows(query, dragged, "And")
    expect(conditionsOf(next)).toEqual([Filter.oneOf("category", ["Supplies"]), Filter.containsText("name", "steel")])
    expect(A.map(menuRows(dragged, next), (each) => each.key)).toEqual(["b", "c", "a"])
  })

  it("starts again from the query when a quick filter changed it, the rows still being written after", () => {
    const held = [steel, pending]
    const query = setFacet(
      queryOfRows(TableQuery.empty, held, "And"),
      name("uom"),
      FacetChoice.make({ values: ["EA"], blank: false })
    )
    const shown = menuRows(held, query)
    expect(A.map(shown, FilterMenuRow.guards.Applied)).toEqual([true, true, false])
    expect(A.map(shown, (each) => O.map(draftOf(each), (read) => read.property))).toEqual([
      O.some("name"),
      O.some("uom"),
      O.some("quantityOnHand")
    ])
  })

  // A row started from the query keeps its key when its value is cleared; a row made again must not take that key.
  it("gives each row it starts again a key no row still being written holds", () => {
    const applied = menuRows([], queryOfRows(TableQuery.empty, [steel], "And"))
    const cleared = A.map(applied, (each) => rowFrom(column("name"), each.key, draft("name", "Contains", [])))
    const query = setFacet(
      queryOfRows(TableQuery.empty, cleared, "And"),
      name("uom"),
      FacetChoice.make({ values: ["EA"], blank: false })
    )
    const keys = A.map(menuRows(cleared, query), (each) => each.key)
    expect([keys.length, A.dedupe(keys).length, A.contains(keys, "applied-0")]).toEqual([2, 2, true])
  })

  it("says nothing it cannot write: a quick filter's value and Not set together", () => {
    const query = setFacet(TableQuery.empty, name("category"), FacetChoice.make({ values: ["Supplies"], blank: true }))
    const shown = menuRows([], query)
    expect([shown.length, A.map(shown, (each) => O.isNone(draftOf(each)))]).toEqual([1, [true]])
  })

  it("replaces one row by its key", () => {
    const changed = row("b", "quantityOnHand", "Lte", ["499"])
    expect(A.map(replaceRow([steel, pending], changed), FilterMenuRow.guards.Applied)).toEqual([true, true])
  })
})

describe("the menu's join", () => {
  it("keeps the person's 'any' when a quick filter clears the query down to one condition", () => {
    const both = setFacet(
      queryOfRows(TableQuery.make({}), [row("a", "quantityOnHand", "Lte", ["499"])], "Or"),
      name("category"),
      FacetChoice.make({ values: ["Supplies"], blank: false })
    )
    expect(joinOf(both)).toBe("Or")
    const one = setFacet(both, name("category"), FacetChoice.make({ values: [], blank: false }))
    expect(conditionsOf(one)).toHaveLength(1)
    expect(menuJoin(one, "And")).toBe("Or")
    expect(joinOf(queryOfRows(one, [row("a", "quantityOnHand", "Lte", ["499"])], menuJoin(one, "And")))).toBe("Or")
    expect(menuJoin(TableQuery.make({}), "Or")).toBe("Or")
  })
})

describe("the fields the menu offers", () => {
  it("lists them in the table's column order, as the headings and the View list do", () => {
    const names = A.map(table.columns, (found) => found.property.name)
    const fields = A.map(
      menuFields(table.columns, () => O.none()),
      (field) => field.column.property.name
    )
    expect(fields).toEqual(A.filter(names, (found) => A.contains(fields, found)))
    const reorderPoint = A.findFirstIndex(fields, (field) => field === "reorderPoint").pipe(O.getOrThrow)
    const lotTracked = A.findFirstIndex(fields, (field) => field === "lotTracked").pipe(O.getOrThrow)
    expect(reorderPoint).toBeLessThan(lotTracked)
  })
})
