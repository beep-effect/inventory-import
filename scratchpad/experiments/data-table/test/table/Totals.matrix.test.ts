/**
 * One row a data type: the calculations the "Every type" column of it offers in the totals row, the row count first,
 * then its policy row (`allowedMetrics`, read from the port's core) with the percentile as the median; and each of
 * them worked out over the table's rows by the held source and drawn, never refused and never drawn as a mismatch.
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"

import { readerTags } from "@beep/locale/LocaleTag"
import { allowedMetrics } from "@beep/table-schema/AggregationPolicy"
import type { PropertyTypeKind } from "@beep/table-schema/DataTypeValues"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import type { QueryRefused } from "@beep/table-schema/QueryRefused"
import { TableQuery } from "@beep/table-schema/TableQuery"
import type { Calculation } from "@beep/table-schema/Totals"
import { SummaryRequest, TotalRequest, TotalValue } from "@beep/table-schema/Totals"

import { readerSettings } from "@inventory/data-table/Formatted.rules"
import { Drawn } from "@inventory/data-table/Kit.rules"
import { TableSource } from "@inventory/data-table/TableSource.rules"
import { calculationsOf, unitSiblingOf } from "@inventory/data-table/TotalChoice.rules"

import {
  everyTypeMetadata,
  everyTypeRows,
  everyTypeSearch,
  everyTypeTable,
  readableEveryTypeCodes
} from "../../EveryType.data.tsx"

// The moment every cell is drawn at.
const now = DateTime.makeUnsafe("2024-01-04T10:00:00.000Z")
const reading = readerSettings(now, readerTags.english)

const table = Result.getOrThrow(everyTypeTable)
const source = TableSource.held(Result.getOrThrow(everyTypeRows), Result.getOrThrow(everyTypeMetadata), {
  locale: readerTags.english,
  search: everyTypeSearch,
  words: readableEveryTypeCodes
})

const columnOf = (type: PropertyTypeKind) =>
  O.getOrThrow(A.findFirst(table.columns, (column) => column.property.definition.dataType.type === type))

const counts = ["Count", "Filled", "ExactDistinct"] as const
const numbers = [...counts, "Sum", "Avg", "Min", "Max", "Median"] as const

// What each type's menu lists, as the screen lists it.
const matrix: ReadonlyArray<readonly [PropertyTypeKind, ReadonlyArray<Calculation>]> = [
  ["Boolean", counts],
  ["Byte", numbers],
  ["Short", numbers],
  ["Integer", numbers],
  ["Long", numbers],
  ["Float", numbers],
  ["Double", numbers],
  ["Decimal", numbers],
  ["String", counts],
  ["Date", [...counts, "Min", "Max", "Median"]],
  ["Timestamp", [...counts, "Min", "Max"]],
  ["Array", counts],
  ["Struct", counts]
]

describe("each data type's calculations in the totals row of the Every type table", () => {
  it("has one row for each of the thirteen data types", () => {
    expect(A.map(matrix, ([type]) => type)).toEqual(R.keys(allowedMetrics))
  })

  it.each(matrix)("%s offers the row count, then its policy row, in order", (type, listed) => {
    const offered = calculationsOf(columnOf(type).metrics)
    expect(offered).toEqual(listed)
    expect(offered).toEqual(calculationsOf(allowedMetrics[type]))
  })

  it.effect.each(matrix)(
    "%s works out every calculation it offers and draws each value",
    Effect.fnUntraced(function* ([type, listed]): Effect.fn.Return<void, QueryRefused> {
      const column = columnOf(type)
      const property = PropertyApiName.make(column.property.name)
      const unit = O.flatMap(column.format, unitSiblingOf)
      const summary = yield* source.summary(
        TableQuery.make({}),
        SummaryRequest.make({
          totals: A.map(listed, (calculation) => TotalRequest.make({ property, calculation, unit })),
          coverage: [property]
        })
      )
      expect(A.map(summary.totals, (total) => total.calculation)).toEqual(listed)
      const drawn = A.getSomes(
        A.map(summary.totals, (total) =>
          TotalValue.guards.Value(total.result)
            ? O.some(
                Drawn.$is("Shown")(
                  column.drawTotal(total.result.value, total.result.as, O.none(), total.result.unit, reading)
                )
              )
            : O.none()
        )
      )
      expect([type, drawn]).toEqual([type, A.map(drawn, () => true)])
      expect(A.every(summary.totals, (total) => !TotalValue.guards.OutOfRange(total.result))).toBe(true)
      expect(summary.coverage[0]?.filled).toBeLessThanOrEqual(summary.rows)
    })
  )
})
