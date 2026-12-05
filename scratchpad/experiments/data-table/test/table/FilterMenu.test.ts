import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as TestSchema from "effect/testing/TestSchema"

import { itemsTable } from "../../DataTable.data.tsx"
import * as Filter from "../../core/Filter/index.ts"
import { PropertyApiName } from "../../core/Identifier/Identifier.model.ts"
import type { ConditionOperator } from "../../table/Condition.ts"
import { FacetChoice } from "../../table/Facet.ts"
import {
  draftOf,
  menuFields,
  menuJoin,
  menuRows,
  queryOfRows,
  replaceRow,
  rowFrom,
  textsFor
} from "../../table/FilterMenu.rules.ts"
import { FilterMenuRow, RowKey } from "../../table/FilterMenu.ts"
import { conditionKindOf, conditionsOf, joinOf, setFacet } from "../../table/QueryEdit.rules.ts"
import { TableQuery } from "../../table/TableQuery.ts"

const table = Result.getOrThrow(itemsTable)
const name = (text: string) => PropertyApiName.make(text)
const column = (property: string) =>
  O.getOrThrow(A.findFirst(table.columns, (found) => found.property.name === property))

const draft = (property: string, operator: ConditionOperator, texts: ReadonlyArray<string>) => ({
  property: name(property),
  operator,
  texts
})

const row = (key: string, property: string, operator: ConditionOperator, texts: ReadonlyArray<string>) =>
  rowFrom(column(property), key, draft(property, operator, texts))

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
      row("a", "name", "Contains", [])._tag,
      row("a", "name", "Contains", ["  "])._tag,
      row("a", "name", "Contains", ["steel"])._tag,
      row("a", "quantityOnHand", "Lte", ["21.5"])._tag,
      row("a", "quantityOnHand", "Between", ["10", ""])._tag,
      row("a", "quantityOnHand", "Between", ["10", "500"])._tag,
      row("a", "category", "IsAnyOf", [])._tag,
      row("a", "category", "IsAnyOf", ["Supplies"])._tag,
      row("a", "firstReceivedOn", "IsNotSet", [])._tag,
      row("a", "lotTracked", "Is", ["true"])._tag,
      row("a", "firstReceivedOn", "Is", ["2024-01-03"])._tag
    ]).toEqual([
      "Pending",
      "Pending",
      "Applied",
      "Pending",
      "Pending",
      "Applied",
      "Pending",
      "Applied",
      "Applied",
      "Applied",
      "Applied"
    ])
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
    expect(A.map(shown, (each) => each._tag)).toEqual(["Applied", "Applied", "Pending"])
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
    expect(A.map(replaceRow([steel, pending], changed), (each) => each._tag)).toEqual(["Applied", "Applied"])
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
      menuFields(table.columns, (found) => conditionKindOf(found.property.definition)),
      (field) => field.column.property.name
    )
    expect(fields).toEqual(A.filter(names, (found) => A.contains(fields, found)))
    expect(fields.indexOf("reorderPoint")).toBeLessThan(fields.indexOf("lotTracked"))
  })
})
