/**
 * Which columns edit, as a table's definition says: Items' eight, Every type's none, and a column marked to edit that
 * shows a derived property, or a type with no editor, refused by name.
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as Result from "effect/Result"

import { ColumnAccess } from "@beep/table-schema/Edit"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { DefinitionProblem } from "@beep/table-schema/TableDefinition"

import { decodeDefinition } from "@inventory/data-table/Definition.rules"
import { Table } from "@inventory/data-table/Table.rules"

import { itemsDefinitionJson } from "../../../../../packages/foundation/modeling/table-schema/test/TableDefinition.fixture.ts"
import { itemsMetadata, itemsTable } from "../../DataTable.data.tsx"
import { everyTypeTable } from "../../EveryType.data.tsx"
import { experimentKit } from "../../kit/ExperimentKit.data.ts"

const items = Result.getOrThrow(itemsTable)
const metadata = Result.getOrThrow(itemsMetadata)

type Marked = { readonly property: { readonly name: string }; readonly access: ColumnAccess }

const editing = (columns: ReadonlyArray<Marked>) =>
  A.map(
    A.filter(columns, ({ access }) => ColumnAccess.is.Edits(access)),
    ({ property }) => property.name
  )

const refused = (input: unknown) =>
  decodeDefinition(input, metadata, experimentKit).pipe(Result.flip, Result.getOrThrow)

// The Items JSON with one column's access changed.
const withAccess: {
  (access: string): (property: string) => unknown
  (property: string, access: string): unknown
} = dual(2, (property: string, access: string): unknown => ({
  ...itemsDefinitionJson,
  columns: A.map(itemsDefinitionJson.columns, (column) =>
    column.property === property ? { ...column, access } : column
  )
}))

const problem = DefinitionProblem.cases

describe("which columns edit in a cell", () => {
  it("the Items table edits the eight columns its form edits, and every other reads", () => {
    const eight = [
      "name",
      "category",
      "uom",
      "unitCost",
      "quantityOnHand",
      "reorderPoint",
      "lotTracked",
      "firstReceivedOn"
    ]
    expect(editing(items.columns)).toEqual(eight)
    const defined = A.map(items.definition.columns, ({ property, access }) => ({
      property: { name: property },
      access
    }))
    expect(editing(defined)).toEqual(eight)
    expect(items.problems).toEqual([])
  })

  it("the Every type table edits nothing and has no problems", () => {
    const everyType = Result.getOrThrow(everyTypeTable)
    expect(editing(everyType.columns)).toEqual([])
    expect(everyType.problems).toEqual([])
  })

  it("the written Items definition reads as the builder's", () => {
    const checked = Result.getOrThrow(decodeDefinition(itemsDefinitionJson, metadata, experimentKit))
    expect(A.map(checked.definition.columns, ({ property, access }) => [property, access])).toEqual(
      A.map(items.definition.columns, ({ property, access }) => [property, access])
    )
  })

  it("refuses a derived column marked to edit, naming it", () => {
    expect(refused(withAccess("isActive", "Edits"))).toEqual([
      problem.DerivedDoesNotEdit.make({ column: PropertyApiName.make("isActive") })
    ])
    const built = Table.of(metadata, experimentKit)
      .columns("name", "discontinuedOn")
      .column("discontinuedOn", { edit: true }).definition
    expect(Result.flip(built).pipe(Result.getOrThrow)).toEqual([
      problem.DerivedDoesNotEdit.make({ column: PropertyApiName.make("discontinuedOn") })
    ])
  })

  it("refuses a column marked to edit whose data type has no editor, naming it and its type", () => {
    expect(refused(withAccess("tags", "Edits"))).toEqual([
      problem.KindDoesNotEdit.make({ column: PropertyApiName.make("tags"), dataType: "Array" })
    ])
    expect(refused(withAccess("createdAt", "Edits"))).toEqual([
      problem.KindDoesNotEdit.make({ column: PropertyApiName.make("createdAt"), dataType: "Timestamp" })
    ])
  })
})
