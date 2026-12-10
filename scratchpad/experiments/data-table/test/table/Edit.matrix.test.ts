/**
 * One row a data type: the editor its column of the Every type table opens with, from the editing policy; and the
 * Items table's columns, where a text that lists its values is picked from a list.
 */
import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import type { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"

import { editorKind } from "@inventory/data-table/EditPolicy.data"
import { editorOf } from "@inventory/data-table/EditPolicy.rules"
import type { EditorKind } from "@inventory/data-table/values/EditorKind.value"

import { itemsTable } from "../../DataTable.data.tsx"
import { everyTypeTable } from "../../EveryType.data.tsx"

const everyType = Result.getOrThrow(everyTypeTable)
const items = Result.getOrThrow(itemsTable)

const columnOf = (type: PropertyTypeKind) =>
  O.getOrThrow(A.findFirst(everyType.columns, (column) => column.property.definition.dataType.type === type))

const matrix: ReadonlyArray<readonly [PropertyTypeKind, EditorKind]> = [
  ["Boolean", "Choice"],
  ["Byte", "None"],
  ["Short", "None"],
  ["Integer", "Whole"],
  ["Long", "None"],
  ["Float", "None"],
  ["Double", "None"],
  ["Decimal", "Exact"],
  ["String", "Text"],
  ["Date", "Day"],
  ["Timestamp", "None"],
  ["Array", "None"],
  ["Struct", "None"]
]

describe("which data types edit, and with which editor", () => {
  it("has one row for each of the thirteen data types", () => {
    expect(A.map(matrix, ([type]) => type)).toEqual(R.keys(editorKind))
  })

  it.each(matrix)("a %s column of the Every type table opens the %s editor", (type, kind) => {
    expect(editorOf(columnOf(type).property.definition)).toBe(kind)
  })

  it("the Items table's columns: a text that lists its values is picked, every other by its type", () => {
    const editors = R.fromEntries(
      A.map(items.columns, (column) => [column.property.name, editorOf(column.property.definition)] as const)
    )
    expect(editors).toEqual({
      name: "Text",
      sku: "Text",
      category: "Choice",
      uom: "Choice",
      unitCost: "Exact",
      quantityOnHand: "Whole",
      reorderPoint: "Whole",
      isActive: "Choice",
      lotTracked: "Choice",
      tags: "None",
      firstReceivedOn: "Day",
      discontinuedOn: "Day",
      dimensions: "None",
      vendors: "None",
      createdAt: "None"
    })
  })
})
