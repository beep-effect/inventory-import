/**
 * A day picked against Every type's Timestamp column. The oracle reads each row's instant in the reader's zone with the
 * platform's own clock, apart from these rules and the interpreter: is it on the day, before its start, after its end.
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { readerTags } from "@beep/locale/LocaleTag"
import type { ConditionOperator } from "@beep/table-schema/Condition"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { TableQuery } from "@beep/table-schema/TableQuery"

import { draftOf, rowFrom } from "@inventory/data-table/FilterMenu.rules"
import { interpret } from "@inventory/data-table/Interpret.rules"
import { FilterMenuRow } from "@inventory/data-table/values/FilterMenuState.value"

import { everyTypeRows, everyTypeTable } from "../../EveryType.data.tsx"

const table = Result.getOrThrow(everyTypeTable)
const rows = Result.getOrThrow(everyTypeRows)
const instant = O.getOrThrow(A.findFirst(table.columns, (column) => column.property.name === "instant"))

// The local day of a row's instant, written year-month-day; none for a blank.
const localDay = (row: (typeof rows)[number]): O.Option<string> =>
  O.map(row.instant, (at) => {
    const local = DateTime.toDate(at)
    const two = (value: number) => pipe(String(value), Str.padStart(2, "0"))
    return `${local.getFullYear()}-${two(local.getMonth() + 1)}-${two(local.getDate())}`
  })

const shown: {
  (
    days: ReadonlyArray<string>
  ): (operator: ConditionOperator) => { readonly row: FilterMenuRow; readonly count: number }
  (operator: ConditionOperator, days: ReadonlyArray<string>): { readonly row: FilterMenuRow; readonly count: number }
} = dual(2, (operator: ConditionOperator, days: ReadonlyArray<string>) => {
  const row = rowFrom(instant, "row-0", { property: PropertyApiName.make("instant"), operator, texts: days })
  expect(FilterMenuRow.guards.Applied(row)).toBe(true)
  const filter = FilterMenuRow.guards.Applied(row) ? O.some(row.filter) : O.none()
  const found = interpret(TableQuery.make({ where: filter }), rows, table.metadata, {
    locale: readerTags.english,
    search: []
  })
  return { row, count: Result.getOrThrow(found).matching }
})

const count = (keep: (day: string) => boolean) => A.filter(rows, (row) => O.exists(localDay(row), keep)).length

describe("a day picked against a column of instants", () => {
  it.each([
    ["Is", ["2024-01-01"], (day: string) => day === "2024-01-01"],
    ["Lte", ["2024-02-02"], (day: string) => day <= "2024-02-02"],
    ["Gt", ["2024-03-03"], (day: string) => day > "2024-03-03"],
    ["Lt", ["2024-02-02"], (day: string) => day < "2024-02-02"],
    ["Gte", ["2024-02-02"], (day: string) => day >= "2024-02-02"],
    ["Between", ["2024-01-15", "2024-02-15"], (day: string) => day >= "2024-01-15" && day <= "2024-02-15"]
  ] as const)("%s %s keeps the rows whose instant falls there, and reads back as the day", (operator, days, keep) => {
    const { row, count: matching } = shown(operator, days)
    expect(matching).toBe(count(keep))
    expect(draftOf(row)).toEqual(O.some({ property: "instant", operator, texts: days }))
  })

  it("keeps blank rows under 'is not', as every negation does", () => {
    const { row, count: matching } = shown("IsNot", ["2024-01-01"])
    expect(matching).toBe(rows.length - count((day) => day === "2024-01-01"))
    expect(draftOf(row)).toEqual(O.some({ property: "instant", operator: "IsNot", texts: ["2024-01-01"] }))
  })

  it("waits for a day it can read, and a range in order", () => {
    const pending: {
      (texts: ReadonlyArray<string>): (operator: ConditionOperator) => boolean
      (operator: ConditionOperator, texts: ReadonlyArray<string>): boolean
    } = dual(2, (operator: ConditionOperator, texts: ReadonlyArray<string>) =>
      FilterMenuRow.guards.Pending(
        rowFrom(instant, "row-0", { property: PropertyApiName.make("instant"), operator, texts })
      )
    )
    expect([
      pending("Is", []),
      pending("Is", ["2024-02-30"]),
      pending("Between", ["2024-03-01", "2024-02-01"])
    ]).toEqual([true, true, true])
  })
})
