/**
 * The totals row's arithmetic on hand-built cells: each data type's exact sum and its range, the average rounded once,
 * the median of an even count, blanks skipped, units added only like with like, and what Filled and Distinct count.
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { readerTags } from "@beep/locale/LocaleTag"

import {
  DateType,
  DecimalType,
  DoubleType,
  FloatType,
  IntegerType,
  LongType,
  StringType
} from "../../core/DataType/index.ts"
import { StructFieldApiName } from "../../core/Identifier/Identifier.model.ts"
import type { PropertyType } from "../../core/Property/Property.model.ts"
import { ArrayType, StructFieldType, StructType } from "../../core/Property/Property.model.ts"
import { Day } from "../../core/Value/Value.model.ts"
import type { TotalCell, TotalColumn } from "../../table/Calculate.rules.ts"
import { calculate, coverageOf, likeWithLike } from "../../table/Calculate.rules.ts"
import { TotalValue } from "../../table/Totals.ts"

const column: {
  (readsUnit: boolean): (type: PropertyType) => TotalColumn
  (type: PropertyType, readsUnit: boolean): TotalColumn
} = dual(2, (type: PropertyType, readsUnit: boolean): TotalColumn => ({
  type,
  readsUnit,
  locale: readerTags.english
}))
const cells = (values: ReadonlyArray<unknown>): ReadonlyArray<TotalCell> =>
  A.map(values, (value) => ({ value: O.fromUndefinedOr(value), unit: O.none() }))
const inUnits = (pairs: ReadonlyArray<readonly [unknown, string | undefined]>): ReadonlyArray<TotalCell> =>
  A.map(pairs, ([value, unit]) => ({ value: O.fromUndefinedOr(value), unit: O.fromUndefinedOr(unit) }))
const decimal = (digits: string) => O.getOrThrow(BigDecimal.fromString(digits))
const day = (text: string): Day => O.getOrThrow(S.decodeOption(Day)(text))

// A value result's digits, as text, for a comparison that reads like the screen's number.
const digitsOf = (result: TotalValue): string | undefined => {
  if (!TotalValue.guards.Value(result)) return undefined
  const value = result.value
  return BigDecimal.isBigDecimal(value) ? value.pipe(BigDecimal.normalize, BigDecimal.format) : String(value)
}

describe("a calculation over values that are not numbers", () => {
  const scores = ArrayType.make({ elementType: IntegerType.make({}) })

  it("refuses a sum and an average of lists rather than reading 0 or dividing by none", () => {
    const lists = cells([[1, 2], [3]])
    expect(calculate(lists, column(scores, false), "Sum")).toEqual(
      TotalValue.cases.NotNumbers.make({ calculation: "Sum" })
    )
    expect(calculate(lists, column(scores, false), "Avg")).toEqual(
      TotalValue.cases.NotNumbers.make({ calculation: "Avg" })
    )
  })
})

describe("an average of doubles near the end of their range", () => {
  it("divides first when the sum would leave the range, so the mean of two largest doubles is the largest", () => {
    const mean = calculate(cells([Number.MAX_VALUE, Number.MAX_VALUE]), column(DoubleType.make({}), false), "Avg")
    expect(TotalValue.guards.Value(mean) && mean.value).toBe(Number.MAX_VALUE)
    const below = calculate(cells([-Number.MAX_VALUE, -Number.MAX_VALUE]), column(DoubleType.make({}), false), "Avg")
    expect(TotalValue.guards.Value(below) && below.value).toBe(-Number.MAX_VALUE)
  })

  it("still refuses a sum past the range, said as out of range", () => {
    expect(calculate(cells([Number.MAX_VALUE, Number.MAX_VALUE]), column(DoubleType.make({}), false), "Sum")).toEqual(
      TotalValue.cases.OutOfRange.make({ calculation: "Sum", as: "Double" })
    )
  })
})

describe("a sum, exact for its data type", () => {
  it("adds decimals from their digits: 0.1 + 0.2 is 0.3, and 1.005 stays 1.005", () => {
    const sum = calculate(
      cells([decimal("0.1"), decimal("0.2"), decimal("1.005")]),
      column(DecimalType.make({}), false),
      "Sum"
    )
    expect(digitsOf(sum)).toBe("1.305")
    expect(TotalValue.guards.Value(sum) && sum.as).toBe("Decimal")
  })

  it("adds longs as a bigint, and refuses a sum one past the long's range", () => {
    const max = 2n ** 63n - 1n
    const fits = calculate(cells([max - 1n, 1n]), column(LongType.make({}), false), "Sum")
    expect(TotalValue.guards.Value(fits) && fits.value).toBe(max)
    const past = calculate(cells([max, 1n]), column(LongType.make({}), false), "Sum")
    expect(past).toEqual(TotalValue.cases.OutOfRange.make({ calculation: "Sum", as: "Long" }))
  })

  it("refuses a sum of whole numbers past the largest safe whole number", () => {
    const past = calculate(cells([Number.MAX_SAFE_INTEGER, 1]), column(IntegerType.make({}), false), "Sum")
    expect(past).toEqual(TotalValue.cases.OutOfRange.make({ calculation: "Sum", as: "Integer" }))
  })

  it("refuses a decimal sum past its stated precision, and lets one with none grow", () => {
    const bounded = DecimalType.make({ precision: O.some(4), scale: O.some(2) })
    expect(
      TotalValue.guards.Value(calculate(cells([decimal("60.00"), decimal("39.99")]), column(bounded, false), "Sum"))
    ).toBe(true)
    expect(calculate(cells([decimal("60.00"), decimal("40.00")]), column(bounded, false), "Sum")).toEqual(
      TotalValue.cases.OutOfRange.make({ calculation: "Sum", as: "Decimal" })
    )
    expect(
      digitsOf(calculate(cells([decimal("99999999.99"), decimal("0.01")]), column(DecimalType.make({}), false), "Sum"))
    ).toBe("100000000")
  })

  it("adds doubles as a double in the order held, held at 15 significant digits (PT9)", () => {
    const sum = calculate(cells([0.1, 0.2]), column(DoubleType.make({}), false), "Sum")
    expect(TotalValue.guards.Value(sum) && [sum.value, sum.as]).toEqual([0.3, "Double"])
  })

  it("holds a total of floats at single precision and of doubles without binary noise (PT9)", () => {
    // 1.1 to 42.9 as floats: a double adds them to 857.9999…; held as a float the sum is 858.
    const floats = A.map(A.range(1, 39), (step) => Math.fround(step * 1.1))
    const valueOf = (result: TotalValue) => (TotalValue.guards.Value(result) ? [result.value, result.as] : undefined)
    expect(valueOf(calculate(cells(floats), column(FloatType.make({}), false), "Sum"))).toEqual([858, "Float"])
    expect(
      valueOf(calculate(cells(A.map([1.45, 21.45], Math.fround)), column(FloatType.make({}), false), "Median"))
    ).toEqual([Math.fround(11.45), "Float"])
    expect(valueOf(calculate(cells([2.714286, 2.714286]), column(DoubleType.make({}), false), "Median"))).toEqual([
      2.714286,
      "Double"
    ])
    expect(calculate(cells(A.map([3e38, 3e38], Math.fround)), column(FloatType.make({}), false), "Sum")).toEqual(
      TotalValue.cases.OutOfRange.make({ calculation: "Sum", as: "Float" })
    )
  })
})

describe("an average and a median", () => {
  it("rounds an average once, half to even, two decimals past the values", () => {
    expect(digitsOf(calculate(cells([1, 2]), column(IntegerType.make({}), false), "Avg"))).toBe("1.5")
    expect(digitsOf(calculate(cells([1, 1, 2]), column(IntegerType.make({}), false), "Avg"))).toBe("1.33")
    // 0.125 at two decimals is a tie: half to even keeps 0.12.
    expect(digitsOf(calculate(cells([0, 0, 0, 0, 0, 0, 0, 1]), column(IntegerType.make({}), false), "Avg"))).toBe(
      "0.12"
    )
  })

  it("rounds an average of a decimal whose type states its decimals to those decimals, half to even", () => {
    const stated = column(DecimalType.make({ scale: O.some(2) }), false)
    // 0.125 and 0.135 are ties at two decimals: half to even gives 0.12 and 0.14.
    expect(digitsOf(calculate(cells([decimal("0.12"), decimal("0.13")]), stated, "Avg"))).toBe("0.12")
    expect(digitsOf(calculate(cells([decimal("0.13"), decimal("0.14")]), stated, "Avg"))).toBe("0.14")
    expect(digitsOf(calculate(cells([decimal("1"), decimal("1"), decimal("2")]), stated, "Avg"))).toBe("1.33")
    // A decimal that states none keeps two decimals past its values.
    expect(
      digitsOf(calculate(cells([decimal("0.12"), decimal("0.13")]), column(DecimalType.make({}), false), "Avg"))
    ).toBe("0.125")
  })

  it("takes the exact mean of the middle two of an even count of whole numbers", () => {
    const median = calculate(cells([4, 1, 2, 3]), column(IntegerType.make({}), false), "Median")
    expect(digitsOf(median)).toBe("2.5")
    expect(TotalValue.guards.Value(median) && median.as).toBe("Decimal")
    expect(digitsOf(calculate(cells([3, 1, 2]), column(IntegerType.make({}), false), "Median"))).toBe("2")
  })

  it("takes the earlier of the middle two days", () => {
    const median = calculate(
      cells([day("2024-03-01"), day("2024-01-01"), day("2024-02-01"), day("2024-04-01")]),
      column(DateType.make({}), false),
      "Median"
    )
    expect(TotalValue.guards.Value(median) && [median.value, median.as]).toEqual(["2024-02-01", "Date"])
  })

  it("finds the lowest and the highest in the type's own order", () => {
    const days = cells([day("2024-03-01"), undefined, day("2023-12-31")])
    expect(digitsOf(calculate(days, column(DateType.make({}), false), "Min"))).toBe("2023-12-31")
    expect(digitsOf(calculate(days, column(DateType.make({}), false), "Max"))).toBe("2024-03-01")
    expect(
      digitsOf(calculate(cells([decimal("10"), decimal("9.5")]), column(DecimalType.make({}), false), "Max"))
    ).toBe("10")
  })
})

describe("blanks and units", () => {
  it("reads Not set when every row is blank, and counts no blank as filled", () => {
    const blanks = cells([undefined, undefined])
    expect(calculate(blanks, column(IntegerType.make({}), false), "Sum")).toEqual(TotalValue.cases.NotSet.make({}))
    expect(calculate(blanks, column(IntegerType.make({}), false), "Filled")).toEqual(
      TotalValue.cases.Counted.make({ count: 0, of: O.some(2) })
    )
    expect(calculate(blanks, column(IntegerType.make({}), false), "Count")).toEqual(
      TotalValue.cases.Counted.make({ count: 2, of: O.none() })
    )
  })

  it("counts an empty text and an empty list as blank", () => {
    expect(coverageOf(cells(["", "kit", undefined]), StringType.make({}))).toBe(1)
    const tags = ArrayType.make({ elementType: StringType.make({}) })
    expect(coverageOf(cells([[], ["fragile"], undefined]), tags)).toBe(1)
  })

  it("reads Mixed units when the rows with a value hold more than one, and the one unit when they share it", () => {
    const quantity = column(IntegerType.make({}), true)
    const mixed = calculate(
      inUnits([
        [10, "BX"],
        [5, "L"],
        [undefined, "EA"]
      ]),
      quantity,
      "Sum"
    )
    expect(mixed).toEqual(TotalValue.cases.MixedUnits.make({ units: ["BX", "L"], withoutUnit: false }))
    const one = calculate(
      inUnits([
        [10, "BX"],
        [5, "BX"],
        [undefined, "EA"]
      ]),
      quantity,
      "Sum"
    )
    expect(TotalValue.guards.Value(one) && [one.value, one.unit]).toEqual([15, O.some("BX")])
    expect(
      TotalValue.guards.MixedUnits(
        calculate(
          inUnits([
            [10, "BX"],
            [5, "L"]
          ]),
          quantity,
          "Min"
        )
      )
    ).toBe(true)
    expect(
      TotalValue.guards.Counted(
        calculate(
          inUnits([
            [10, "BX"],
            [5, "L"]
          ]),
          quantity,
          "Filled"
        )
      )
    ).toBe(true)
  })

  it("counts a row with a value and no unit as a unit of its own", () => {
    expect(
      likeWithLike(
        inUnits([
          [10, "BX"],
          [5, "BX"]
        ])
      )
    ).toEqual(likeWithLike(inUnits([[1, "BX"]])))
    expect(
      calculate(
        inUnits([
          [10, "BX"],
          [5, undefined]
        ]),
        column(IntegerType.make({}), true),
        "Sum"
      )
    ).toEqual(TotalValue.cases.MixedUnits.make({ units: ["BX"], withoutUnit: true }))
    const bare = calculate(
      inUnits([
        [10, undefined],
        [5, undefined]
      ]),
      column(IntegerType.make({}), true),
      "Sum"
    )
    expect(TotalValue.guards.Value(bare) && [bare.value, O.isNone(bare.unit)]).toEqual([15, true])
  })
})

describe("distinct values", () => {
  it("counts a list's different elements", () => {
    const tags = ArrayType.make({ elementType: StringType.make({}) })
    const found = calculate(
      cells([["fragile", "kitted"], ["fragile"], [], undefined]),
      column(tags, false),
      "ExactDistinct"
    )
    expect(found).toEqual(TotalValue.cases.Counted.make({ count: 2, of: O.none() }))
  })

  it("counts groups of fields by every field, a missing optional one as none", () => {
    const size = StructType.make({
      fields: [
        StructFieldType.make({ apiName: StructFieldApiName.make("width"), dataType: IntegerType.make({}) }),
        StructFieldType.make({
          apiName: StructFieldApiName.make("depth"),
          dataType: IntegerType.make({}),
          presence: "Optional"
        })
      ]
    })
    const found = calculate(
      cells([{ width: 2, depth: O.some(3) }, { width: 2, depth: 3 }, { width: 2 }, { width: 2, depth: O.none() }]),
      column(size, false),
      "ExactDistinct"
    )
    expect(found).toEqual(TotalValue.cases.Counted.make({ count: 2, of: O.none() }))
  })

  it("counts 1.5 and 1.50 as one decimal", () => {
    const found = calculate(
      cells([decimal("1.5"), decimal("1.50"), decimal("2")]),
      column(DecimalType.make({}), false),
      "ExactDistinct"
    )
    expect(found).toEqual(TotalValue.cases.Counted.make({ count: 2, of: O.none() }))
  })
})
