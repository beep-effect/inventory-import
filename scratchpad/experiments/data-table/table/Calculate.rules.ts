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
import type * as Equivalence from "effect/Equivalence"
import { dual } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import { isValueOf } from "../core/Property/Property.behavior.ts"
import { PropertyType } from "../core/Property/Property.model.ts"
import { Day } from "../core/Value/Value.model.ts"
import { isBlankFor, sortable } from "./Order.rules.ts"
import { Calculation, TotalScalar, TotalValue } from "./Totals.ts"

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

/**
 * The one unit every cell with a value holds, or `MixedUnits` when they hold more than one (a cell with no unit counting
 * as one of its own). Count, Filled and Distinct count rows and values, never quantities, so they never ask.
 *
 * @category rules
 */
export const likeWithLike = (
  cells: ReadonlyArray<TotalCell>
): Result.Result<O.Option<string>, TotalValue.MixedUnits> => {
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

// A sum, an average or a median of floats is held at the 7 significant digits a float keeps ("763.4", out of range
// beyond single precision’s range) and of doubles at 15, so the result hides binary rounding noise.
const floatTotal: {
  (calculation: Calculation, total: number, unit: O.Option<string>): (tag: PropertyTypeKind) => TotalValue
  (tag: PropertyTypeKind, calculation: Calculation, total: number, unit: O.Option<string>): TotalValue
} = dual(4, (tag: PropertyTypeKind, calculation: Calculation, total: number, unit: O.Option<string>): TotalValue => {
  // 15 digits of the largest doubles can round past the range; those keep their own digits.
  const rounded = Number(total.toPrecision(15))
  const held = tag === "Float" ? Math.fround(Number(total.toPrecision(7))) : Number.isFinite(rounded) ? rounded : total
  return Number.isFinite(total) && Number.isFinite(held)
    ? TotalValue.cases.Value.make({ value: held, as: tag === "Float" ? "Float" : "Double", unit })
    : TotalValue.cases.OutOfRange.make({ calculation, as: tag === "Float" ? "Float" : "Double" })
})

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
const unitsAt: {
  (scale: number): (value: BigDecimal.BigDecimal) => bigint
  (value: BigDecimal.BigDecimal, scale: number): bigint
} = dual(2, (value: BigDecimal.BigDecimal, scale: number): bigint => value.value * 10n ** BigInt(scale - value.scale))

// Whole digits of a decimal: 0 for |x| < 1.
const wholeDigits = (value: BigDecimal.BigDecimal): number => {
  const truncated = value.pipe(BigDecimal.abs, BigDecimal.truncate)
  const whole = truncated.value * 10n ** BigInt(Math.max(-truncated.scale, 0))
  return whole === 0n ? 0 : `${whole}`.length
}

// A decimal sum leaves its type's range only where the column's decimal type states a precision (M1): more whole
// digits than precision less scale. With none stated, a decimal sum is exact and has no range to leave.
const decimalFits: {
  (value: BigDecimal.BigDecimal): (type: PropertyType) => boolean
  (type: PropertyType, value: BigDecimal.BigDecimal): boolean
} = dual(
  2,
  (type: PropertyType, value: BigDecimal.BigDecimal): boolean =>
    !PropertyType.guards.Decimal(type) ||
    O.match(type.precision, {
      onNone: () => true,
      onSome: (precision) =>
        O.match(type.scale, {
          onNone: () => wholeDigits(value) <= precision,
          onSome: (scale) => wholeDigits(value) <= precision - scale
        })
    })
)

// A sum of floats or doubles, added in the order the rows are held, whatever the sort, so a sort never changes the
// total. No number among the values (a list) is refused, never added as 0.
const floatSum: {
  (values: ReadonlyArray<unknown>, unit: O.Option<string>): (tag: PropertyTypeKind) => TotalValue
  (tag: PropertyTypeKind, values: ReadonlyArray<unknown>, unit: O.Option<string>): TotalValue
} = dual(3, (tag: PropertyTypeKind, values: ReadonlyArray<unknown>, unit: O.Option<string>): TotalValue => {
  const numbers = A.filter(values, P.isNumber)
  return A.isReadonlyArrayEmpty(numbers)
    ? TotalValue.cases.NotNumbers.make({ calculation: "Sum" })
    : floatTotal(tag, "Sum", Num.sumAll(numbers), unit)
})

// An exact total's whole part, its digits read at scale 0.
const wholeOf = (total: BigDecimal.BigDecimal): bigint => total.value * 10n ** BigInt(Math.max(-total.scale, 0))

const isSafeWhole = (whole: bigint): boolean =>
  whole >= BigInt(Number.MIN_SAFE_INTEGER) && whole <= BigInt(Number.MAX_SAFE_INTEGER)

const isLong = (whole: bigint): boolean => whole >= longMin && whole <= longMax

// A sum of bytes, shorts or whole numbers as a safe whole number, none when it leaves that range.
const sumAsWhole = (total: BigDecimal.BigDecimal): O.Option<TotalScalar> =>
  total.pipe(
    wholeOf,
    O.liftPredicate(isSafeWhole),
    O.map((whole) => Number(whole))
  )

// A sum of longs as a long, none when it leaves a long's range.
const sumAsLong = (total: BigDecimal.BigDecimal): O.Option<TotalScalar> => total.pipe(wholeOf, O.liftPredicate(isLong))

// An exact sum, the data type it is drawn as, and its value when it stays within that type's range.
const exactSum: {
  (total: BigDecimal.BigDecimal): (type: PropertyType) => readonly [as: PropertyTypeKind, fitted: O.Option<TotalScalar>]
  (type: PropertyType, total: BigDecimal.BigDecimal): readonly [as: PropertyTypeKind, fitted: O.Option<TotalScalar>]
} = dual(
  2,
  (type: PropertyType, total: BigDecimal.BigDecimal): readonly [as: PropertyTypeKind, fitted: O.Option<TotalScalar>] =>
    isWholeKind(type.type)
      ? ["Integer", sumAsWhole(total)]
      : PropertyTypeKind.is.Long(type.type)
        ? ["Long", sumAsLong(total)]
        : ["Decimal", O.liftPredicate(total, (sum) => decimalFits(type, sum))]
)

// PT6, read from the port and not asked: the port gives a Sum a Numeric result, not a value of the column's own type,
// so a sum of bytes, shorts or whole numbers is bounded as a safe whole number (decision integer-is-a-safe-integer),
// not by the column's own narrower range; a sum of longs as a long; a sum of floats or doubles must be finite (held as
// `floatTotal` says).
const sumOf: {
  (values: A.NonEmptyReadonlyArray<unknown>, unit: O.Option<string>): (type: PropertyType) => TotalValue
  (type: PropertyType, values: A.NonEmptyReadonlyArray<unknown>, unit: O.Option<string>): TotalValue
} = dual(3, (type: PropertyType, values: A.NonEmptyReadonlyArray<unknown>, unit: O.Option<string>): TotalValue => {
  if (isFloatKind(type.type)) return floatSum(type.type, values, unit)
  const decimals = A.getSomes(A.map(values, exact))
  // A value that is not a number this arithmetic reads (a list) is never added as 0.
  if (A.isReadonlyArrayEmpty(decimals)) return TotalValue.cases.NotNumbers.make({ calculation: "Sum" })
  const [as, fitted] = exactSum(type, BigDecimal.sumAll(decimals))
  return O.match(fitted, {
    onNone: () => TotalValue.cases.OutOfRange.make({ calculation: "Sum", as }),
    onSome: (scalar) => TotalValue.cases.Value.make({ value: scalar, as, unit })
  })
})

const halfEven: {
  (divisor: bigint): (numerator: bigint) => bigint
  (numerator: bigint, divisor: bigint): bigint
} = dual(2, (numerator: bigint, divisor: bigint): bigint => {
  const quotient = numerator / divisor
  const twice = 2n * (numerator % divisor < 0n ? -(numerator % divisor) : numerator % divisor)
  const away = numerator < 0n ? -1n : 1n
  return twice > divisor || (twice === divisor && quotient % 2n !== 0n) ? quotient + away : quotient
})

// An average of a decimal whose type states the most decimals its values may hold (a unit cost's, read from its value
// type’s schema) is rounded once, half to even, to those decimals.
const statedDecimals = (type: PropertyType): O.Option<number> =>
  PropertyType.guards.Decimal(type) ? type.scale : O.none()

// An average of a column whose type states no decimals is exact division rounded once, half to even, at two decimals
// more than the most any value holds (an Integer's to 2; of floats and doubles, a double, printed with every digit it
// holds).
const averageOf: {
  (values: A.NonEmptyReadonlyArray<unknown>, unit: O.Option<string>): (type: PropertyType) => TotalValue
  (type: PropertyType, values: A.NonEmptyReadonlyArray<unknown>, unit: O.Option<string>): TotalValue
} = dual(3, (type: PropertyType, values: A.NonEmptyReadonlyArray<unknown>, unit: O.Option<string>): TotalValue => {
  if (isFloatKind(type.type)) {
    const numbers = A.filter(values, P.isNumber)
    if (A.isReadonlyArrayEmpty(numbers)) return TotalValue.cases.NotNumbers.make({ calculation: "Avg" })
    const total = Num.sumAll(numbers)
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
  const total = A.reduce(decimals, 0n, (sum, found) => sum + unitsAt(found, held))
  const count = BigInt(decimals.length)
  const roundedAt = (scale: number): TotalValue => {
    const average =
      scale >= held
        ? halfEven(total * 10n ** BigInt(scale - held), count)
        : halfEven(total, count * 10n ** BigInt(held - scale))
    return TotalValue.cases.Value.make({
      value: BigDecimal.normalize(BigDecimal.make(average, scale)),
      as: "Decimal",
      unit
    })
  }
  return O.match(statedDecimals(type), { onNone: () => roundedAt(held + 2), onSome: roundedAt })
})

// -----------------------------------------------------------------------------
// Order: lowest, highest, median
// -----------------------------------------------------------------------------

const isDay = S.is(Day)

const ordered: {
  (values: ReadonlyArray<unknown>): (column: TotalColumn) => ReadonlyArray<unknown>
  (column: TotalColumn, values: ReadonlyArray<unknown>): ReadonlyArray<unknown>
} = dual(2, (column: TotalColumn, values: ReadonlyArray<unknown>): ReadonlyArray<unknown> =>
  O.match(sortable(column.type, column.locale), {
    onNone: () => values,
    onSome: (scalar) => A.sort(values, scalar.order)
  })
)

// For an even count, the median is the mean of the middle two values, or the earlier date for calendar days.
// The mean is exact for whole numbers, longs and decimals (half of a sum has at most one more decimal: 1 and 2 give
// 1.5) and a / 2 + b / 2 as a double for floats and doubles (no overflow); a whole-number median is drawn as a decimal,
// since it may carry .5.
const medianOf: {
  (values: A.NonEmptyReadonlyArray<unknown>, unit: O.Option<string>): (column: TotalColumn) => TotalValue
  (column: TotalColumn, values: A.NonEmptyReadonlyArray<unknown>, unit: O.Option<string>): TotalValue
} = dual(3, (column: TotalColumn, values: A.NonEmptyReadonlyArray<unknown>, unit: O.Option<string>): TotalValue => {
  const tag = column.type.type
  const sorted = ordered(column, values)
  const lower = sorted[Math.floor((sorted.length - 1) / 2)]
  const upper = sorted[Math.floor(sorted.length / 2)]
  const value: {
    (as: PropertyTypeKind): (scalar: TotalScalar) => TotalValue
    (scalar: TotalScalar, as: PropertyTypeKind): TotalValue
  } = dual(2, (scalar: TotalScalar, as: PropertyTypeKind) => TotalValue.cases.Value.make({ value: scalar, as, unit }))
  if (tag === "Date") return isDay(lower) ? value(lower, "Date") : TotalValue.cases.NotSet.make({})
  if (isFloatKind(tag))
    return P.isNumber(lower) && P.isNumber(upper)
      ? floatTotal(tag, "Median", lower / 2 + upper / 2, unit)
      : TotalValue.cases.NotSet.make({})
  return O.match(O.all([exact(lower), exact(upper)]), {
    onNone: () => TotalValue.cases.NotSet.make({}),
    onSome: ([low, high]) => {
      const sum = BigDecimal.sum(low, high)
      return BigDecimal.make(sum.value * 5n, sum.scale + 1).pipe(BigDecimal.normalize, value("Decimal"))
    }
  })
})

// The lowest or the highest value, of the column's own type.
const extremeOf: {
  (
    values: A.NonEmptyReadonlyArray<unknown>,
    unit: O.Option<string>,
    highest: boolean
  ): (column: TotalColumn) => TotalValue
  (column: TotalColumn, values: A.NonEmptyReadonlyArray<unknown>, unit: O.Option<string>, highest: boolean): TotalValue
} = dual(
  4,
  (
    column: TotalColumn,
    values: A.NonEmptyReadonlyArray<unknown>,
    unit: O.Option<string>,
    highest: boolean
  ): TotalValue => {
    const sorted = ordered(column, values)
    const found = highest ? A.last(sorted) : A.head(sorted)
    return found.pipe(
      O.filter(isTotalScalar),
      O.match({
        onNone: () => TotalValue.cases.NotSet.make({}),
        onSome: (scalar) => TotalValue.cases.Value.make({ value: scalar, as: column.type.type, unit })
      })
    )
  }
)

const isTotalScalar = S.is(TotalScalar)

// -----------------------------------------------------------------------------
// Distinct
// -----------------------------------------------------------------------------

// A field of a group of fields, read as the guard reads it: an absent, null or `None` field is none, an `Option` read
// through.
const fieldOf: {
  (name: string): (group: object) => O.Option<unknown>
  (group: object, name: string): O.Option<unknown>
} = dual(2, (group: object, name: string): O.Option<unknown> => {
  const raw: unknown = P.hasProperty(group, name) ? group[name] : undefined
  return O.isOption(raw) ? raw : P.isNullish(raw) ? O.none() : O.some(raw)
})

// Whether two values of a type are the same: a scalar by its data type's equality (1.5 and 1.50 are one decimal, two
// instants at the same time one instant), a group of fields field by field, a list element by element.
const equalsOf: {
  (locale: string): (type: PropertyType) => Equivalence.Equivalence<unknown>
  (type: PropertyType, locale: string): Equivalence.Equivalence<unknown>
} = dual(2, (type: PropertyType, locale: string): Equivalence.Equivalence<unknown> =>
  PropertyType.matchOrElse(
    type,
    {
      Array: ({ elementType }) => {
        const element = equalsOf(elementType, locale)
        return (self: unknown, that: unknown) =>
          A.isArray(self) &&
          A.isArray(that) &&
          self.length === that.length &&
          A.every(self, (item, at) => element(item, that[at]))
      },
      Struct:
        ({ fields }) =>
        (self: unknown, that: unknown) =>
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
)

/**
 * Whether two values of a column that reads a unit are the same value: the same number by the data type's equality,
 * and the same unit (both blank, or one text). Grouping and Distinct both key on it.
 *
 * @category rules
 */
export const sameInItsUnit =
  (equals: Equivalence.Equivalence<unknown>) =>
  (
    self: { readonly value: unknown; readonly unit: O.Option<string> },
    that: { readonly value: unknown; readonly unit: O.Option<string> }
  ): boolean =>
    equals(self.value, that.value) && sameUnit(self.unit, that.unit)

const sameUnit = O.makeEquivalence(Str.Equivalence)

// A list column counts its distinct elements, as the facets and the filters read a list, and a blank is never a
// distinct value.
const distinctOf: {
  (values: ReadonlyArray<unknown>): (column: TotalColumn) => number
  (column: TotalColumn, values: ReadonlyArray<unknown>): number
} = dual(2, (column: TotalColumn, values: ReadonlyArray<unknown>): number =>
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
)

// -----------------------------------------------------------------------------
// One calculation
// -----------------------------------------------------------------------------

/**
 * One calculation over a column's cells, in the order the rows are held.
 *
 * **Details**
 *
 * Count is the rows; Filled the rows holding a value, of the rows; Distinct the different values (a list's elements).
 * Sum, Average, Min, Max and the median read only the rows with a value: none reads "Not set"; more than one unit
 * reads "Mixed units" (PT1). A sum is exact for its data type and refused beyond its range (PT6); an average is rounded
 * once, to the decimals its column's type states, else at two decimals more than its values hold; the median is exact.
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
  const values = A.getSomes(A.map(filled, (cell) => cell.value))
  const counted: {
    (of: O.Option<number>): (count: number) => TotalValue
    (count: number, of: O.Option<number>): TotalValue
  } = dual(2, (count: number, of: O.Option<number>) => TotalValue.cases.Counted.make({ count, of }))
  const ofValues = (
    read: (input: { readonly values: A.NonEmptyReadonlyArray<unknown>; readonly unit: O.Option<string> }) => TotalValue
  ): TotalValue =>
    A.isReadonlyArrayNonEmpty(values)
      ? Result.match(column.readsUnit ? likeWithLike(filled) : Result.succeed(O.none<string>()), {
          onFailure: (mixed): TotalValue => mixed,
          onSuccess: (unit) => read({ values, unit })
        })
      : TotalValue.cases.NotSet.make({})
  return Calculation.match(calculation, {
    Count: () => counted(cells.length, O.none()),
    Filled: () => counted(filled.length, O.some(cells.length)),
    // A column that reads a unit counts each number in each unit once (PG1, `sameInItsUnit`), as its groups do.
    ExactDistinct: () =>
      counted(
        column.readsUnit
          ? A.dedupeWith(
              A.getSomes(A.map(filled, ({ value, unit }) => O.map(value, (found) => ({ value: found, unit })))),
              sameInItsUnit(equalsOf(column.type, column.locale))
            ).length
          : distinctOf(column, values),
        O.none()
      ),
    Sum: () => ofValues(({ values: found, unit }) => sumOf(column.type, found, unit)),
    Avg: () => ofValues(({ values: found, unit }) => averageOf(column.type, found, unit)),
    Min: () => ofValues(({ values: found, unit }) => extremeOf(column, found, unit, false)),
    Max: () => ofValues(({ values: found, unit }) => extremeOf(column, found, unit, true)),
    Median: () => ofValues(({ values: found, unit }) => medianOf(column, found, unit))
  })
})
