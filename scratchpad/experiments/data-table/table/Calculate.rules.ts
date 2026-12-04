/**
 * The totals row's arithmetic, pure: one calculation over one column's values in the rows a query leaves, exact for
 * each data type. A blank value is skipped (decision a-calculation-skips-blank-values), a column in more than one unit
 * reads "Mixed units" (decision a-total-adds-only-like-with-like), and a result that would leave its type's range is
 * refused with why, never shown wrong.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import { isValueOf } from "../core/Property/Property.behavior.ts"
import { PropertyType } from "../core/Property/Property.model.ts"
import { Day } from "../core/Value/Value.model.ts"
import { isBlankFor, sortable } from "./Order.rules.ts"
import type { Calculation } from "./Totals.ts"
import { TotalScalar, TotalValue } from "./Totals.ts"

/**
 * One row's cell as a calculation reads it: its value (absent when the row holds none) and, where the column reads a
 * unit from a sibling, that sibling's text.
 *
 * @category models
 */
export interface TotalCell {
  readonly value: O.Option<unknown>
  readonly unit: O.Option<string>
}

/**
 * The column a calculation works over: its data type, whether its own format reads a unit (so it adds only like with
 * like), and the person's language (the order a value is the lowest or the highest in).
 *
 * @category models
 */
export interface TotalColumn {
  readonly type: PropertyType
  readonly readsUnit: boolean
  readonly locale: string
}

// -----------------------------------------------------------------------------
// Blanks and units
// -----------------------------------------------------------------------------

/**
 * The cells whose value is the column's own and not blank (R30: a value that is not the column's own is blank, as the
 * interpreter reads it), so Filled and the blanks add up to the rows.
 *
 * @category rules
 */
export const filledCells: {
  (type: PropertyType): (cells: ReadonlyArray<TotalCell>) => ReadonlyArray<TotalCell>
  (cells: ReadonlyArray<TotalCell>, type: PropertyType): ReadonlyArray<TotalCell>
} = dual(2, (cells: ReadonlyArray<TotalCell>, type: PropertyType): ReadonlyArray<TotalCell> => {
  const blank = isBlankFor(isValueOf(type))
  return A.filter(cells, (cell) => !blank(cell.value))
})

/**
 * How many of the cells hold a value: the coverage line's number, and Filled's.
 *
 * @category rules
 */
export const coverageOf: {
  (type: PropertyType): (cells: ReadonlyArray<TotalCell>) => number
  (cells: ReadonlyArray<TotalCell>, type: PropertyType): number
} = dual(2, (cells: ReadonlyArray<TotalCell>, type: PropertyType): number => filledCells(cells, type).length)

// PROVISIONAL PT1 (asked of Benjamin: which calculations read "Mixed units", and by which unit): the rule was asked for
// Sum and Average; Min, Max and the median of a column in mixed units read "Mixed units" too, by the same like-with-like
// rule (a lowest of "0" beside boxes and litres compares nothing). The unit is the one the column's own format reads
// (Qty on hand's UoM), whatever display format the person chose. A row with a value and no unit counts as a unit of
// its own, so "10 BX" and "5" never add up to "15 BX"; when no row with a value has a unit, the number is shown bare.
// The decision says a number shows "only when every filtered row shares one unit"; this reads it as every filtered row
// that holds a value (a blank is skipped, decision a-calculation-skips-blank-values), so a search leaving 2 EA rows and
// 2 BX rows whose only filled reorder points are EA sums to "704 EA", not "Mixed units". Also asked of Benjamin.
/**
 * The one unit every cell with a value holds, or `MixedUnits` when they hold more than one (a cell with no unit counting
 * as one of its own). Count, Filled and Distinct count rows and values, never quantities, so they never ask.
 *
 * @category rules
 */
export const likeWithLike = (
  cells: ReadonlyArray<TotalCell>
): Result.Result<O.Option<string>, typeof TotalValue.cases.MixedUnits.Type> => {
  const units = A.dedupe(A.getSomes(A.map(cells, (cell) => cell.unit)))
  const withoutUnit = A.some(cells, (cell) => O.isNone(cell.unit))
  return units.length + (withoutUnit && A.isReadonlyArrayNonEmpty(units) ? 1 : 0) > 1
    ? Result.fail(TotalValue.cases.MixedUnits.make({ units, withoutUnit }))
    : Result.succeed(A.head(units))
}

// -----------------------------------------------------------------------------
// Exact numbers
// -----------------------------------------------------------------------------

const wholeKinds = ["Byte", "Short", "Integer"] as const
const floatKinds = ["Float", "Double"] as const

const isWholeKind = (tag: PropertyTypeKind): boolean => A.contains<PropertyTypeKind>(wholeKinds, tag)
const isFloatKind = (tag: PropertyTypeKind): boolean => A.contains<PropertyTypeKind>(floatKinds, tag)

// PROVISIONAL PT9 (asked of Benjamin: how many digits a total of floats or doubles shows): a sum, an average or a
// median worked out over floats is held at single precision, as the Float it is, at the 7 significant digits a float
// keeps ("763.4", the cells' own 1.1 to 42.9 added; a median "21.45"), and drawn in the fewest digits that read back as
// it; over doubles it is held at 15 significant digits, the digits a double always keeps, so binary noise
// ("2.7142860000000004") is never shown. A float beyond single
// precision's range is out of range. A different answer changes this one rule.
const floatTotal = (
  tag: PropertyTypeKind,
  calculation: Calculation,
  total: number,
  unit: O.Option<string>
): TotalValue => {
  // 15 digits of the largest doubles can round past the range; those keep their own digits.
  const rounded = Number(total.toPrecision(15))
  const held = tag === "Float" ? Math.fround(Number(total.toPrecision(7))) : Number.isFinite(rounded) ? rounded : total
  return Number.isFinite(total) && Number.isFinite(held)
    ? TotalValue.cases.Value.make({ value: held, as: tag === "Float" ? "Float" : "Double", unit })
    : TotalValue.cases.OutOfRange.make({ calculation, as: tag === "Float" ? "Float" : "Double" })
}

const longMin = -(2n ** 63n)
const longMax = 2n ** 63n - 1n

// A held number as an exact decimal: a whole number or a long from its digits, a decimal as it is. A float is never
// read this way (its sum and average are floats).
const exact = (value: unknown): O.Option<BigDecimal.BigDecimal> =>
  BigDecimal.isBigDecimal(value)
    ? O.some(value)
    : P.isBigInt(value)
      ? O.some(BigDecimal.fromBigInt(value))
      : P.isNumber(value) && Number.isSafeInteger(value)
        ? O.some(BigDecimal.fromBigInt(BigInt(value)))
        : O.none()

// The digits of a decimal at a scale at least its own, as a whole number of that scale's units.
const unitsAt = (value: BigDecimal.BigDecimal, scale: number): bigint => value.value * 10n ** BigInt(scale - value.scale)

// Whole digits of a decimal: 0 for |x| < 1.
const wholeDigits = (value: BigDecimal.BigDecimal): number => {
  const truncated = value.pipe(BigDecimal.abs, BigDecimal.truncate)
  const whole = truncated.value * 10n ** BigInt(Math.max(-truncated.scale, 0))
  return whole === 0n ? 0 : `${whole}`.length
}

// A decimal sum leaves its type's range only where the column's decimal type states a precision (M1): more whole
// digits than precision less scale. With none stated, a decimal sum is exact and has no range to leave.
const decimalFits = (type: PropertyType, value: BigDecimal.BigDecimal): boolean =>
  type.type !== "Decimal" ||
  O.match(type.precision, {
    onNone: () => true,
    onSome: (precision) => wholeDigits(value) <= precision - O.getOrElse(type.scale, () => 0)
  })

// PROVISIONAL PT6 (grounded, not asked: the port's Sum gives a Numeric, not a value of the column's own type): a sum of
// bytes, shorts or whole numbers is bounded as a safe whole number (decision integer-is-a-safe-integer), not by the
// column's own narrower range; a sum of longs as a long; a sum of floats or doubles must be finite (held as PT9 says).
const sumOf = (
  type: PropertyType,
  values: A.NonEmptyReadonlyArray<unknown>,
  unit: O.Option<string>
): TotalValue => {
  const tag = type.type
  const value = (scalar: TotalScalar, as: PropertyTypeKind) => TotalValue.cases.Value.make({ value: scalar, as, unit })
  const outOfRange = (as: PropertyTypeKind) => TotalValue.cases.OutOfRange.make({ calculation: "Sum", as })
  if (isFloatKind(tag)) {
    const numbers = A.filter(values, P.isNumber)
    if (A.isReadonlyArrayEmpty(numbers)) return TotalValue.cases.NotNumbers.make({ calculation: "Sum" })
    // Added in the order the rows are held, whatever the sort, so a sort never changes the total.
    return floatTotal(tag, "Sum", A.reduce(numbers, 0, (sum, found) => sum + found), unit)
  }
  const decimals = A.getSomes(A.map(values, exact))
  // A value that is not a number this arithmetic reads (a list) is never added as 0.
  if (A.isReadonlyArrayEmpty(decimals)) return TotalValue.cases.NotNumbers.make({ calculation: "Sum" })
  const total = BigDecimal.sumAll(decimals)
  if (isWholeKind(tag)) {
    const whole = total.value * 10n ** BigInt(Math.max(-total.scale, 0))
    return whole >= BigInt(Number.MIN_SAFE_INTEGER) && whole <= BigInt(Number.MAX_SAFE_INTEGER)
      ? value(Number(whole), "Integer")
      : outOfRange("Integer")
  }
  if (tag === "Long") {
    const whole = total.value * 10n ** BigInt(Math.max(-total.scale, 0))
    return whole >= longMin && whole <= longMax ? value(whole, "Long") : outOfRange("Long")
  }
  return decimalFits(type, total) ? value(total, "Decimal") : outOfRange("Decimal")
}

const halfEven = (numerator: bigint, divisor: bigint): bigint => {
  const quotient = numerator / divisor
  const twice = 2n * (numerator % divisor < 0n ? -(numerator % divisor) : numerator % divisor)
  const away = numerator < 0n ? -1n : 1n
  return twice > divisor || (twice === divisor && quotient % 2n !== 0n) ? quotient + away : quotient
}

// An average of a decimal whose type states the most decimals its values may hold (a unit cost's, read from its value
// type's schema) is rounded once, half to even, to those decimals, as
// decisions/2026-12-04-an-average-of-money-keeps-the-columns-decimals.md says.
const statedDecimals = (type: PropertyType): O.Option<number> => (type.type === "Decimal" ? type.scale : O.none())

// PROVISIONAL PT3 (asked of Benjamin: how many decimals an average shows), for every column whose type states no
// decimals: the average of whole numbers, longs and decimals is exact division rounded once, half to even, at two
// decimals more than the most any value holds (an Integer's average to 2 decimals); of floats and doubles, a double.
// Nothing rounds it again: it is printed with every digit it holds.
const averageOf = (type: PropertyType, values: A.NonEmptyReadonlyArray<unknown>, unit: O.Option<string>): TotalValue => {
  if (isFloatKind(type.type)) {
    const numbers = A.filter(values, P.isNumber)
    if (A.isReadonlyArrayEmpty(numbers)) return TotalValue.cases.NotNumbers.make({ calculation: "Avg" })
    const total = A.reduce(numbers, 0, (sum, found) => sum + found)
    // A sum past the double's range still has a mean within it: each value is divided first, then added.
    const mean = Number.isFinite(total)
      ? total / numbers.length
      : A.reduce(numbers, 0, (sum, found) => sum + found / numbers.length)
    return floatTotal(type.type, "Avg", mean, unit)
  }
  const decimals = A.getSomes(A.map(values, exact))
  // No number to divide (a list): refused, never a division by none.
  if (A.isReadonlyArrayEmpty(decimals)) return TotalValue.cases.NotNumbers.make({ calculation: "Avg" })
  // Added exactly at the most decimals any value holds, then divided once to the average's own decimals.
  const held = Math.max(0, ...A.map(decimals, (found) => found.scale))
  const scale = O.getOrElse(statedDecimals(type), () => held + 2)
  const total = A.reduce(decimals, 0n, (sum, found) => sum + unitsAt(found, held))
  const count = BigInt(decimals.length)
  const average =
    scale >= held ? halfEven(total * 10n ** BigInt(scale - held), count) : halfEven(total, count * 10n ** BigInt(held - scale))
  return TotalValue.cases.Value.make({
    value: BigDecimal.normalize(BigDecimal.make(average, scale)),
    as: "Decimal",
    unit
  })
}

// -----------------------------------------------------------------------------
// Order: lowest, highest, median
// -----------------------------------------------------------------------------

const isDay = S.is(Day)

const ordered = (column: TotalColumn, values: ReadonlyArray<unknown>): ReadonlyArray<unknown> =>
  O.match(sortable(column.type, column.locale), {
    onNone: () => values,
    onSome: (scalar) => A.sort(values, scalar.order)
  })

// PROVISIONAL PT2 (asked of Benjamin: the median of an even count): the middle value of an odd count; of an even count,
// for whole numbers, longs and decimals the exact mean of the middle two (half of a sum has at most one more decimal,
// so it is exact: 1 and 2 give 1.5), for floats and doubles a / 2 + b / 2 as a double (no overflow), for days the
// earlier of the middle two. A whole-number median is drawn as a decimal, since it may carry .5.
const medianOf = (column: TotalColumn, values: A.NonEmptyReadonlyArray<unknown>, unit: O.Option<string>): TotalValue => {
  const tag = column.type.type
  const sorted = ordered(column, values)
  const lower = sorted[Math.floor((sorted.length - 1) / 2)]
  const upper = sorted[Math.floor(sorted.length / 2)]
  const value = (scalar: TotalScalar, as: PropertyTypeKind) => TotalValue.cases.Value.make({ value: scalar, as, unit })
  if (tag === "Date") return isDay(lower) ? value(lower, "Date") : TotalValue.cases.NotSet.make({})
  if (isFloatKind(tag))
    return P.isNumber(lower) && P.isNumber(upper)
      ? floatTotal(tag, "Median", lower / 2 + upper / 2, unit)
      : TotalValue.cases.NotSet.make({})
  return O.match(O.all([exact(lower), exact(upper)]), {
    onNone: () => TotalValue.cases.NotSet.make({}),
    onSome: ([low, high]) => {
      const sum = BigDecimal.sum(low, high)
      return value(BigDecimal.normalize(BigDecimal.make(sum.value * 5n, sum.scale + 1)), "Decimal")
    }
  })
}

// The lowest or the highest value, of the column's own type.
const extremeOf = (
  column: TotalColumn,
  values: A.NonEmptyReadonlyArray<unknown>,
  unit: O.Option<string>,
  highest: boolean
): TotalValue => {
  const sorted = ordered(column, values)
  const found = highest ? A.last(sorted) : A.head(sorted)
  return O.match(
    O.filter(found, isTotalScalar),
    {
      onNone: () => TotalValue.cases.NotSet.make({}),
      onSome: (scalar) => TotalValue.cases.Value.make({ value: scalar, as: column.type.type, unit })
    }
  )
}

const isTotalScalar = S.is(TotalScalar)

// -----------------------------------------------------------------------------
// Distinct
// -----------------------------------------------------------------------------

// A field of a group of fields, read as the guard reads it: an absent, null or `None` field is none, an `Option` read
// through.
const fieldOf = (group: object, name: string): O.Option<unknown> => {
  const raw: unknown = P.hasProperty(group, name) ? group[name] : undefined
  return O.isOption(raw) ? raw : P.isNullish(raw) ? O.none() : O.some(raw)
}

// Whether two values of a type are the same: a scalar by its data type's equality (1.5 and 1.50 are one decimal, two
// instants at the same time one instant), a group of fields field by field, a list element by element.
const equalsOf = (type: PropertyType, locale: string): ((self: unknown, that: unknown) => boolean) =>
  PropertyType.matchOrElse(
    type,
    {
      Array: ({ elementType }) => {
        const element = equalsOf(elementType, locale)
        return (self: unknown, that: unknown) =>
          A.isArray(self) && A.isArray(that) && self.length === that.length && A.every(self, (item, at) => element(item, that[at]))
      },
      Struct: ({ fields }) => (self: unknown, that: unknown) =>
        P.isObject(self) &&
        P.isObject(that) &&
        A.every(fields, (field) => {
          const left = fieldOf(self, field.apiName)
          const right = fieldOf(that, field.apiName)
          return O.isSome(left) && O.isSome(right)
            ? equalsOf(field.dataType, locale)(left.value, right.value)
            : O.isNone(left) && O.isNone(right)
        })
    },
    (scalarType) =>
      O.match(sortable(scalarType, locale), {
        onNone: () => (self: unknown, that: unknown) => self === that,
        onSome: (scalar) => scalar.equals
      })
  )

// PROVISIONAL PG1 (asked of Benjamin: are 10 EA and 10 BX one value or two): where a column's own format reads a unit
// from a sibling, a value is its number and its unit together, so 10 EA and 10 BX are two groups when the rows are
// grouped by the column and two values to Distinct under it: a group count and the Distinct beside it always agree. A
// value whose unit is blank is the number alone. A different answer changes this one rule.
/**
 * Whether two values of a column that reads a unit are the same value: the same number by the data type's equality,
 * and the same unit (both blank, or one text). Grouping and Distinct both key on it.
 *
 * @category rules
 */
export const sameInItsUnit =
  (equals: (self: unknown, that: unknown) => boolean) =>
  (self: { readonly value: unknown; readonly unit: O.Option<string> }, that: { readonly value: unknown; readonly unit: O.Option<string> }): boolean =>
    equals(self.value, that.value) && sameUnit(self.unit, that.unit)

const sameUnit = O.makeEquivalence(Str.Equivalence)

// PROVISIONAL PT4 (asked of Benjamin: distinct tags or distinct lists): a list column counts its distinct elements, as
// the facets and the filters read a list ("fragile, kitted" holds two values); a blank is never a distinct value.
const distinctOf = (column: TotalColumn, values: ReadonlyArray<unknown>): number =>
  PropertyType.matchOrElse(
    column.type,
    {
      Array: ({ elementType }) =>
        A.dedupeWith(
          A.flatMap(values, (value) => (A.isArray(value) ? value : [])),
          equalsOf(elementType, column.locale)
        ).length
    },
    () => A.dedupeWith(values, equalsOf(column.type, column.locale)).length
  )

// -----------------------------------------------------------------------------
// One calculation
// -----------------------------------------------------------------------------

/**
 * One calculation over a column's cells, in the order the rows are held.
 *
 * **Details**
 *
 * Count is the rows; Filled the rows holding a value, of the rows; Distinct the different values (a list's elements,
 * PT4). Sum, Average, Min, Max and the median read only the rows with a value: none reads "Not set"; more than one unit
 * reads "Mixed units" (PT1). A sum is exact for its data type and refused beyond its range (PT6); an average is rounded
 * once, to the decimals its column's type states, else as PT3 says; the median is exact (PT2).
 *
 * **Gotchas**
 *
 * The calculation is taken as admitted for the column's data type: the source holds it to the port's metrics policy
 * first and refuses another (a sum of a text) with why.
 *
 * @category rules
 */
export const calculate: {
  (column: TotalColumn, calculation: Calculation): (cells: ReadonlyArray<TotalCell>) => TotalValue
  (cells: ReadonlyArray<TotalCell>, column: TotalColumn, calculation: Calculation): TotalValue
} = dual(3, (cells: ReadonlyArray<TotalCell>, column: TotalColumn, calculation: Calculation): TotalValue => {
  const filled = filledCells(cells, column.type)
  const values = A.map(filled, (cell) => O.getOrUndefined(cell.value))
  const counted = (count: number, of: O.Option<number>) => TotalValue.cases.Counted.make({ count, of })
  const ofValues = (read: (values: A.NonEmptyReadonlyArray<unknown>, unit: O.Option<string>) => TotalValue): TotalValue =>
    A.isReadonlyArrayNonEmpty(values)
      ? Result.match(column.readsUnit ? likeWithLike(filled) : Result.succeed(O.none<string>()), {
          onFailure: (mixed): TotalValue => mixed,
          onSuccess: (unit) => read(values, unit)
        })
      : TotalValue.cases.NotSet.make({})
  switch (calculation) {
    case "Count":
      return counted(cells.length, O.none())
    case "Filled":
      return counted(filled.length, O.some(cells.length))
    case "ExactDistinct":
      // A column that reads a unit counts each number in each unit once (PG1, `sameInItsUnit`), as its groups do.
      return counted(
        column.readsUnit
          ? A.dedupeWith(
              A.map(filled, (cell) => ({ value: O.getOrUndefined(cell.value), unit: cell.unit })),
              sameInItsUnit(equalsOf(column.type, column.locale))
            ).length
          : distinctOf(column, values),
        O.none()
      )
    case "Sum":
      return ofValues((found, unit) => sumOf(column.type, found, unit))
    case "Avg":
      return ofValues((found, unit) => averageOf(column.type, found, unit))
    case "Min":
      return ofValues((found, unit) => extremeOf(column, found, unit, false))
    case "Max":
      return ofValues((found, unit) => extremeOf(column, found, unit, true))
    case "Median":
      return ofValues((found, unit) => medianOf(column, found, unit))
  }
})
