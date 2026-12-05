import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
/**
 * What holds for any column of whole numbers with blanks: Filled and the blanks add up to the rows, the distinct values
 * are never more than the filled ones, and the exact sum is the plain sum of the values.
 */
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { readerTags } from "@beep/locale/LocaleTag"
import { IntegerType } from "@beep/table-schema/DataType"
import { TotalValue } from "@beep/table-schema/Totals"

import { calculate } from "@inventory/data-table/Calculate.rules"

const small = S.Int.check(S.isGreaterThanOrEqualTo(-1000), S.isLessThanOrEqualTo(1000))
const someValues = small.pipe(S.UndefinedOr, S.Array)
const column = { type: IntegerType.make({}), readsUnit: false, locale: readerTags.english }
const cellsOf = (values: ReadonlyArray<number | undefined>) =>
  A.map(values, (value) => ({ value: O.fromUndefinedOr(value), unit: O.none<string>() }))
const countOf = (result: TotalValue): number => (TotalValue.guards.Counted(result) ? result.count : -1)

describe("the totals of any column of whole numbers", () => {
  it.prop("adds Filled and the blanks up to the rows", [someValues], ([values]) => {
    const cells = cellsOf(values)
    const blanks = A.filter(values, (value) => value === undefined).length
    expect(countOf(calculate(cells, column, "Filled")) + blanks).toBe(countOf(calculate(cells, column, "Count")))
  })

  it.prop("counts no more distinct values than filled ones", [someValues], ([values]) => {
    const cells = cellsOf(values)
    expect(countOf(calculate(cells, column, "ExactDistinct"))).toBeLessThanOrEqual(
      countOf(calculate(cells, column, "Filled"))
    )
  })

  it.prop("sums to the plain sum of the values, or Not set when none is filled", [someValues], ([values]) => {
    const filled = A.filter(values, (value): value is number => value !== undefined)
    const sum = calculate(cellsOf(values), column, "Sum")
    if (A.isReadonlyArrayNonEmpty(filled)) expect(TotalValue.guards.Value(sum) && sum.value).toBe(Num.sumAll(filled))
    else assertTrue(TotalValue.guards.NotSet(sum))
  })
})
