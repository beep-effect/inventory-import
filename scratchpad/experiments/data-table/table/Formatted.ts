/**
 * Drawing a cell through a formatting rule: the column's value made into what the rule prints (a number as its exact
 * digits, a day, an instant, a yes or no, a text), and the rule's sibling read from the same row as text. The rule reads
 * the row; the cell receives only the printed text.
 *
 * @packageDocumentation
 */
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import * as React from "react"

import type { PropertyTypeKind } from "../core/DataType/DataType.values.ts"
import { Day } from "../core/Value/Value.model.ts"
import type { FormatContext, ValueFormat } from "../core/ValueFormat/index.ts"
import { FormatInput, FormatRefused, formatValue } from "../core/ValueFormat/index.ts"
import { shortestFloat } from "../primitives/CellFormat.rules.ts"
import { Drawn } from "./Kit.ts"

const number = (value: O.Option<BigDecimal.BigDecimal>): O.Option<FormatInput> =>
  O.map(value, (digits) => FormatInput.cases.Number.make({ value: digits }))

/**
 * What a rule prints of a value the column holds, by the column's data type: a number as its exact decimal digits (a
 * float by the fewest digits that read back as it, as its cell writes it), a day, an instant, a yes or no, a text.
 * A list or a group of fields has none: no rule of the port prints one.
 *
 * @category formatting
 */
export const formatInputOf: {
  (value: unknown): (tag: PropertyTypeKind) => O.Option<FormatInput>
  (tag: PropertyTypeKind, value: unknown): O.Option<FormatInput>
} = dual(2, (tag: PropertyTypeKind, value: unknown): O.Option<FormatInput> => {
  switch (tag) {
    case "Byte":
    case "Short":
    case "Integer":
    case "Double":
      return P.isNumber(value) ? number(BigDecimal.fromNumber(value)) : O.none()
    case "Float":
      return P.isNumber(value) ? number(BigDecimal.fromNumber(shortestFloat(value))) : O.none()
    case "Long":
      return P.isBigInt(value)
        ? pipe(value, BigDecimal.fromBigInt, O.some, number)
        : P.isNumber(value)
          ? number(BigDecimal.fromNumber(value))
          : O.none()
    case "Decimal":
      return BigDecimal.isBigDecimal(value) ? pipe(value, O.some, number) : O.none()
    case "Date":
      return O.map(S.decodeUnknownOption(Day)(value), (day) => FormatInput.cases.Day.make({ value: day }))
    case "Timestamp":
      return DateTime.isDateTime(value)
        ? O.some(FormatInput.cases.Instant.make({ value: DateTime.toUtc(value) }))
        : O.none()
    case "Boolean":
      return P.isBoolean(value) ? O.some(FormatInput.cases.Flag.make({ value })) : O.none()
    case "String":
      return P.isString(value) ? O.some(FormatInput.cases.Text.make({ value })) : O.none()
    case "Array":
    case "Struct":
      return O.none()
  }
})

// A sibling's text: a text, or a present option of one; an empty text is none (PF1, in `siblingText`).
const textOf = (value: unknown): O.Option<string> =>
  P.isString(value)
    ? O.liftPredicate(value, Str.isNonEmpty)
    : O.isOption(value)
      ? O.flatMap(value, textOf)
      : O.none()

/**
 * The reader's settings a rule reads besides the row: the app's locale, the reader's zone, and now.
 *
 * @category models
 */
export interface ReaderSettings {
  readonly locale: string
  readonly zone: string
  readonly now: DateTime.Utc
}

const readerZone = new Intl.DateTimeFormat("en-US").resolvedOptions().timeZone

/**
 * The settings of whoever reads the screen: en-US, as every cell of the app is written, the browser's zone, and the
 * moment of drawing.
 *
 * @category constructors
 */
export const readerSettings = (): ReaderSettings => ({ locale: "en-US", zone: readerZone, now: DateTime.nowUnsafe() })

/**
 * The context a rule prints in for one row: the reader's settings, and each sibling read from the row by name.
 *
 * @category constructors
 */
export const rowContext: {
  (settings: ReaderSettings): (row: unknown) => FormatContext
  (row: unknown, settings: ReaderSettings): FormatContext
} = dual(
  2,
  (row: unknown, settings: ReaderSettings): FormatContext => ({
    ...settings,
    sibling: (name) => (P.hasProperty(row, name) ? textOf(row[name]) : O.none())
  })
)

const Printed = (props: { readonly text: string }) => props.text

/**
 * A present value of the column's own type, with the column's data type.
 *
 * @category models
 */
export interface TypedValue {
  readonly tag: PropertyTypeKind
  readonly value: unknown
}

/**
 * Prints a present value of the column's own type through a rule: the text, or why it cannot (a value no rule of its
 * kind prints is `NotItsValue`).
 *
 * @category formatting
 */
export const printFormatted: {
  (rule: ValueFormat, context: FormatContext): (cell: TypedValue) => Result.Result<string, FormatRefused>
  (cell: TypedValue, rule: ValueFormat, context: FormatContext): Result.Result<string, FormatRefused>
} = dual(
  3,
  (cell: TypedValue, rule: ValueFormat, context: FormatContext): Result.Result<string, FormatRefused> =>
    O.match(formatInputOf(cell.tag, cell.value), {
      onNone: () => Result.fail(FormatRefused.make({ reason: "NotItsValue", text: `${cell.value}` })),
      onSome: (input) => formatValue(input, rule, context)
    })
)

/**
 * Draws a present value of the column's own type through a rule: the printed text, or `Refused` with why and the
 * value as written.
 *
 * @category formatting
 */
export const drawFormatted: {
  (rule: ValueFormat, context: FormatContext): (cell: TypedValue) => Drawn
  (cell: TypedValue, rule: ValueFormat, context: FormatContext): Drawn
} = dual(
  3,
  (cell: TypedValue, rule: ValueFormat, context: FormatContext): Drawn =>
    Result.match(printFormatted(cell, rule, context), {
      onFailure: (refusal) => Drawn.Refused({ reason: refusal.reason, text: refusal.text }),
      onSuccess: (text) => Drawn.Shown({ element: React.createElement(Printed, { text }) })
    })
)
