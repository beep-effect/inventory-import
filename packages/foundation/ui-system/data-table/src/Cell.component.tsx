/**
 * The cells: one for each data type of the floor, a code and a money cell for a column or value type that asks, and
 * the two a draw falls back to (nothing to show, a value the column could not show). Each is drawn as an element.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import type * as DateTime from "effect/DateTime"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import type * as Formatters from "@beep/locale/Formatters"
import type { CalendarDay } from "@beep/schema/LocalDate"
import type { FormatRefusedReason } from "@beep/table-schema/ValueFormatBehavior"

import { Code } from "@inventory/ui/Code.component"
import { NotSet } from "@inventory/ui/NotSet.component"
import { Badge } from "@inventory/ui/components/badge"

import {
  formatDecimal,
  formatFloat,
  formatMoney,
  formatMoneyTotal,
  formatWhole,
  itemCountSentence,
  mismatchSentence
} from "./CellFormat.rules.ts"
import { cellWords } from "./CellWords.data.ts"
import type { CellProps } from "./Kit.rules.ts"
import { defaultLabel } from "./Label.rules.ts"
import { isBlank } from "./Order.rules.ts"

type CellTitledTextProps = { readonly text: string }

/**
 * A cell's text with that text on hover, so a column cut short still says the whole value.
 *
 * @category constructors
 */
export const CellTitledText = (props: CellTitledTextProps) => <span title={props.text}>{props.text}</span>

type CellNumberProps = CellProps<number | bigint>

/**
 * A whole number in a cell, with thousands separators: "1,234,567".
 *
 * @category constructors
 */
export const CellNumber = (props: CellNumberProps) => (
  <CellTitledText text={formatWhole(props.value, props.formatters)} />
)

type CellFloatProps = CellProps<number>

/**
 * A single-precision number in a cell, in its fewest digits: "1.1".
 *
 * @category constructors
 */
export const CellFloat = (props: CellFloatProps) => <CellTitledText text={formatFloat(props.value, props.formatters)} />

type CellTextProps = CellProps<string>

/**
 * A text in a cell. An empty text is blank to the whole interpreter (`isBlank`), so the cell says it is not set, as the "is empty" filter finds it.
 *
 * @category constructors
 */
export const CellText = (props: CellTextProps) =>
  isBlank(O.some(props.value)) ? <NotSet /> : <CellTitledText text={props.value} />

type CellDecimalProps = CellProps<BigDecimal.BigDecimal>

/**
 * A decimal in a cell, read from its digits.
 *
 * @category constructors
 */
export const CellDecimal = (props: CellDecimalProps) => (
  <CellTitledText text={formatDecimal(props.value, props.formatters)} />
)

type CellDateProps = CellProps<CalendarDay>

/**
 * A day in a cell, as written (year-month-day), in figures that line up and with no hover title.
 *
 * @category constructors
 */
export const CellDate = (props: CellDateProps) => <span className="tabular-nums">{props.value}</span>

type CellTimestampProps = CellProps<DateTime.Utc>

/**
 * A moment in a cell, in the reader's language and zone: its day and its time to the minute.
 *
 * @category constructors
 */
export const CellTimestamp = (props: CellTimestampProps) =>
  props.formatters.dateIn(props.value, props.formatters.reader.zone, "DayAndShortTime")

type CellBooleanProps = CellProps<boolean>

/**
 * A yes or no in a cell, in words.
 *
 * @category constructors
 */
export const CellBoolean = (props: CellBooleanProps) => (
  <CellTitledText text={props.value ? cellWords.yes : cellWords.no} />
)

type CellTagProps = CellProps<ReadonlyArray<unknown>>

/**
 * A list in a cell: its words as outline badges, anything else counted. An empty list is a value that is not set.
 *
 * @category constructors
 */
export const CellTag = (props: CellTagProps) => {
  const words = A.filter(props.value, P.isString)
  const others = props.value.length - words.length
  return A.isReadonlyArrayEmpty(props.value) ? (
    <NotSet />
  ) : (
    <span className="inline-flex gap-1">
      {A.map(words, (word, index) => (
        <Badge key={`${index}-${word}`} variant="outline">
          {word}
        </Badge>
      ))}
      {others > 0 ? <span className="text-muted-foreground">{itemCountSentence(others)}</span> : null}
    </span>
  )
}

// One field's value in words in the reader's language, for a group of fields; a value with no words of its own is
// said to be not shown.
const fieldText: {
  (formatters: Formatters.Formatters): (value: unknown) => string
  (value: unknown, formatters: Formatters.Formatters): string
} = dual(2, (value: unknown, formatters: Formatters.Formatters): string =>
  P.isString(value)
    ? value
    : P.isNumber(value) || P.isBigInt(value)
      ? formatWhole(value, formatters)
      : P.isBoolean(value)
        ? value
          ? cellWords.yes
          : cellWords.no
        : BigDecimal.isBigDecimal(value)
          ? formatDecimal(value, formatters)
          : cellWords.notShown
)

type CellFieldsProps = CellProps<{ readonly [field: string]: unknown }>

/**
 * A group of fields in a cell, each as its label and its value in words; a value with no words of its own is said to be not shown.
 *
 * @category constructors
 */
export const CellFields = (props: CellFieldsProps) => (
  <span className="text-muted-foreground">
    {pipe(
      R.toEntries(props.value),
      A.map(([name, value]) => `${defaultLabel(name)}: ${fieldText(value, props.formatters)}`),
      A.join(" · ")
    )}
  </span>
)

type CellCodeProps = CellProps<string>

/**
 * A code in a cell, in the kit's code face.
 *
 * @category constructors
 */
export const CellCode = (props: CellCodeProps) => <Code>{props.value}</Code>

type CellMoneyProps = CellProps<BigDecimal.BigDecimal>

/**
 * An amount of money in a cell, in US dollars, read from the decimal's digits.
 *
 * @category constructors
 */
export const CellMoney = (props: CellMoneyProps) => <CellTitledText text={formatMoney(props.value, props.formatters)} />

type CellMoneyTotalProps = CellProps<BigDecimal.BigDecimal>

/**
 * A total of money in a cell, in US dollars, with every decimal it holds.
 *
 * @category constructors
 */
export const CellMoneyTotal = (props: CellMoneyTotalProps) => formatMoneyTotal(props.value, props.formatters)

/**
 * An absent value the property allows: the cell says it is not set.
 *
 * @category constructors
 */
export const CellBlank = () => <NotSet />

/**
 * A required value that is missing: the reason, in ink, on the red-tinted cell the row draws.
 *
 * @category constructors
 */
export const CellMissing = () => cellWords.missing

/**
 * What the mismatch cell takes: what the column expected.
 *
 * @category models
 */
export interface CellMismatchProps {
  readonly expected: string
}

/**
 * A value its guard refused: shown with what the column expected, never hidden.
 *
 * @category constructors
 */
export const CellMismatch = (props: CellMismatchProps) => (
  <span className="text-destructive">{mismatchSentence(props.expected)}</span>
)

/**
 * What the refused cell takes: why the format could not print the value, and the value as written.
 *
 * @category models
 */
export interface CellRefusedProps {
  readonly reason: FormatRefusedReason
  readonly text: string
}

/**
 * A value the column's format could not print: why, and the value as written, never hidden.
 *
 * @category constructors
 */
export const CellRefused = (props: CellRefusedProps) => (
  <span className="text-destructive">{`${cellWords.refused[props.reason]}: ${props.text}`}</span>
)
