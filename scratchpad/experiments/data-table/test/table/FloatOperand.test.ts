/**
 * A number typed against Every type's Float column is read in single precision, as the column holds it: "is 1.1"
 * keeps the rows the cell shows as 1.1.
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"

import { readerTags } from "@beep/locale/LocaleTag"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { TableQuery } from "@beep/table-schema/TableQuery"

import { rowFrom } from "@inventory/data-table/FilterMenu.rules"
import { interpret } from "@inventory/data-table/Interpret.rules"
import { FilterMenuRow } from "@inventory/data-table/values/FilterMenuState.value"

import { everyTypeRows, everyTypeTable } from "../../EveryType.data.tsx"

const table = Result.getOrThrow(everyTypeTable)
const rows = Result.getOrThrow(everyTypeRows)
const float = O.getOrThrow(A.findFirst(table.columns, (column) => column.property.name === "float"))

describe("a number typed against a Float column", () => {
  it("'is 1.1' keeps the rows holding 1.1 in single precision", () => {
    const row = rowFrom(float, "row-0", { property: PropertyApiName.make("float"), operator: "Is", texts: ["1.1"] })
    const filter = FilterMenuRow.guards.Applied(row) ? O.some(row.filter) : O.none()
    const found = interpret(TableQuery.make({ where: filter }), rows, table.metadata, {
      locale: readerTags.english,
      search: []
    })
    const expected = A.filter(rows, (held) => O.contains(held.float, Math.fround(1.1))).length
    expect(expected).toBeGreaterThan(0)
    expect(Result.getOrThrow(found).matching).toBe(expected)
  })
})
