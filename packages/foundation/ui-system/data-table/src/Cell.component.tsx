/**
 * The cells: one for each data type of the floor, a code and a money cell for a column or value type that asks, and
 * the two a draw falls back to (nothing to show, a value the column could not show). Each is drawn as an element.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import type * as DateTime from "effect/DateTime"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"

import type { CalendarDay } from "@beep/schema/LocalDate"
import type { FormatRefusedReason } from "@beep/table-schema/ValueFormatBehavior"

import { Code } from "@inventory/ui/Code.component"
import { when } from "@inventory/ui/Dates.rules"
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

// A cell's text with that text on hover, as today's held list sets a plain-text cell: a column cut short still says
// the whole value.
export const CellTitledText = (props: CellTitledTextProps) => <span title={props.text}>{props.text}</span>

type CellNumberProps = CellProps<number | bigint>

export const CellNumber = (props: CellNumberProps) => <CellTitledText text={formatWhole(props.value)} />

type CellFloatProps = CellProps<number>

export const CellFloat = (props: CellFloatProps) => <CellTitledText text={formatFloat(props.value)} />

type CellTextProps = CellProps<string>

// An empty text is blank to the whole interpreter (R5, `isBlank`): the cell says it as one, as "is empty" finds it.
export const CellText = (props: CellTextProps) =>
  isBlank(O.some(props.value)) ? <NotSet /> : <CellTitledText text={props.value} />

type CellDecimalProps = CellProps<BigDecimal.BigDecimal>

export const CellDecimal = (props: CellDecimalProps) => <CellTitledText text={formatDecimal(props.value)} />

type CellDateProps = CellProps<CalendarDay>

// A day reads as written, year-month-day, in figures that line up (and with no hover title, as today's Items day
// cells), as the decision "a day in a table reads as written" says.
export const CellDate = (props: CellDateProps) => <span className="tabular-nums">{props.value}</span>

type CellTimestampProps = CellProps<DateTime.Utc>

export const CellTimestamp = (props: CellTimestampProps) => when(props.value)

type CellBooleanProps = CellProps<boolean>

export const CellBoolean = (props: CellBooleanProps) => (
  <CellTitledText text={props.value ? cellWords.yes : cellWords.no} />
)

type CellTagProps = CellProps<ReadonlyArray<unknown>>

// A list: its words as outline badges, anything else counted. An empty list is a value that is not set.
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

// One field's value in words, for a group of fields; a value with no words of its own is said to be not shown.
const fieldText = (value: unknown): string =>
  P.isString(value)
    ? value
    : P.isNumber(value) || P.isBigInt(value)
      ? formatWhole(value)
      : P.isBoolean(value)
        ? value
          ? cellWords.yes
          : cellWords.no
        : BigDecimal.isBigDecimal(value)
          ? formatDecimal(value)
          : cellWords.notShown

type CellFieldsProps = CellProps<{ readonly [field: string]: unknown }>

export const CellFields = (props: CellFieldsProps) => (
  <span className="text-muted-foreground">
    {pipe(
      R.toEntries(props.value),
      A.map(([name, value]) => `${defaultLabel(name)}: ${fieldText(value)}`),
      A.join(" · ")
    )}
  </span>
)

type CellCodeProps = CellProps<string>

export const CellCode = (props: CellCodeProps) => <Code>{props.value}</Code>

type CellMoneyProps = CellProps<BigDecimal.BigDecimal>

export const CellMoney = (props: CellMoneyProps) => <CellTitledText text={formatMoney(props.value)} />

type CellMoneyTotalProps = CellProps<BigDecimal.BigDecimal>

export const CellMoneyTotal = (props: CellMoneyTotalProps) => formatMoneyTotal(props.value)

export const CellBlank = () => <NotSet />

// A required value that is missing: the reason, in ink, on the red-tinted cell the row draws.
export const CellMissing = () => cellWords.missing

/**
 * What the mismatch cell takes: what the column expected.
 *
 * @category models
 */
export interface CellMismatchProps {
  readonly expected: string
}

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

export const CellRefused = (props: CellRefusedProps) => (
  <span className="text-destructive">{`${cellWords.refused[props.reason]}: ${props.text}`}</span>
)
