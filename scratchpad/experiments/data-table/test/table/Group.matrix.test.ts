/**
 * One row a data type: whether the "Every type" column of it may group rows, held to its policy row
 * (`allowedGroupings`, read from the port's core by the type's tag); and, for each that may, the held source's groups of
 * the table's rows by it, adding up to the rows, or its refusal naming the column for each that may not.
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import { readerTags } from "@beep/locale/LocaleTag"

import {
  everyTypeMetadata,
  everyTypeRows,
  everyTypeSearch,
  everyTypeTable,
  readableEveryTypeCodes
} from "../../EveryType.data.tsx"
import { allowedGroupings } from "../../core/Aggregation/Aggregation.policy.ts"
import type { PropertyTypeKind } from "../../core/DataType/DataType.values.ts"
import { PropertyApiName } from "../../core/Identifier/Identifier.model.ts"
import { groupableColumns, groups } from "../../table/Group.rules.ts"
import { GroupLevel } from "../../table/Group.ts"
import type { QueryRefused } from "../../table/QueryRefused.ts"
import { TableQuery } from "../../table/TableQuery.ts"
import { TableSource } from "../../table/TableSource.ts"
import type { TableSummary } from "../../table/Totals.ts"
import { SummaryRequest } from "../../table/Totals.ts"

const table = Result.getOrThrow(everyTypeTable)
const source = TableSource.held(Result.getOrThrow(everyTypeRows), Result.getOrThrow(everyTypeMetadata), {
  locale: readerTags.english,
  search: everyTypeSearch,
  words: readableEveryTypeCodes
})

const columnOf = (type: PropertyTypeKind) =>
  O.getOrThrow(A.findFirst(table.columns, (column) => column.property.definition.dataType.type === type))

// Whether each type's column offers "Group by", as the screen offers it.
const matrix: ReadonlyArray<readonly [PropertyTypeKind, boolean]> = [
  ["Boolean", true],
  ["Byte", true],
  ["Short", true],
  ["Integer", true],
  ["Long", true],
  ["Float", true],
  ["Double", true],
  ["Decimal", true],
  ["String", true],
  ["Date", true],
  ["Timestamp", true],
  ["Array", false],
  ["Struct", false]
]

describe("each data type's grouping in the Every type table", () => {
  it("has one row for each of the thirteen data types", () => {
    expect(A.map(matrix, ([type]) => type)).toEqual(R.keys(allowedGroupings))
  })

  it.each(matrix)("%s groups rows as its policy row says", (type, offered) => {
    const column = columnOf(type)
    expect(column.groupings).toEqual(allowedGroupings[type])
    expect(groups(column)).toBe(offered)
    expect(A.contains(groupableColumns(table.columns), column.property.name)).toBe(offered)
  })

  it.effect.each(matrix)(
    "%s groups the table's rows into groups that add up, or is refused naming it",
    Effect.fnUntraced(function* ([type, offered]): Effect.fn.Return<void, TableSummary | QueryRefused> {
      const property = PropertyApiName.make(columnOf(type).property.name)
      const asked = source.summary(
        TableQuery.make({}),
        SummaryRequest.make({ totals: [], coverage: [], groupBy: [GroupLevel.make({ property })] })
      )
      if (offered) {
        const summary = yield* asked
        expect(A.reduce(summary.groups, 0, (sum, group) => sum + group.count)).toBe(summary.rows)
      } else {
        const refused = yield* Effect.flip(asked)
        expect(A.map(refused.reasons, (reason) => reason.type)).toEqual(["GroupingNotAllowed"])
      }
    })
  )
})
