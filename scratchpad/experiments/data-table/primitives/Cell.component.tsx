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

import type { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { Code } from "@inventory/ui/Code.component"
import { when } from "@inventory/ui/Dates.rules"
import { NotSet } from "@inventory/ui/NotSet.component"
import { Badge } from "@inventory/ui/components/badge"

import type { Day } from "../core/Value/Value.model.ts"
import type { FormatRefusedReason } from "../core/ValueFormat/ValueFormat.behavior.ts"
import type { CellProps } from "../table/Kit.ts"
import { defaultLabel } from "../table/Label.rules.ts"
import { isBlank } from "../table/Order.rules.ts"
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

// A cell's text with that text on hover, as today's held list sets a plain-text cell: a column cut short still says
// the whole value.
const TitledText = (props: { readonly text: string }) => <span title={props.text}>{props.text}</span>

const NumberCell = (props: CellProps<number | bigint>) => <TitledText text={formatWhole(props.value)} />

const FloatCell = (props: CellProps<number>) => <TitledText text={formatFloat(props.value)} />

// An empty text is blank to the whole interpreter (R5, `isBlank`): the cell says it as one, as "is empty" finds it.
const TextCell = (props: CellProps<string>) =>
  isBlank(O.some(props.value)) ? <NotSet /> : <TitledText text={props.value} />

const DecimalCell = (props: CellProps<BigDecimal.BigDecimal>) => <TitledText text={formatDecimal(props.value)} />

// A day reads as written, year-month-day, in figures that line up (and with no hover title, as today's Items day
// cells), as decisions/2026-12-04-a-day-in-a-table-reads-as-written.md says.
const DateCell = (props: CellProps<Day>) => <span className="tabular-nums">{props.value}</span>

const TimestampCell = (props: CellProps<DateTime.Utc>) => when(props.value)

const BooleanCell = (props: CellProps<boolean>) => <TitledText text={props.value ? cellWords.yes : cellWords.no} />

// A list: its words as outline badges, anything else counted. An empty list is a value that is not set.
const TagCell = (props: CellProps<ReadonlyArray<unknown>>) => {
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

const FieldsCell = (props: CellProps<{ readonly [field: string]: unknown }>) => (
  <span className="text-muted-foreground">
    {pipe(
      R.toEntries(props.value),
      A.map(([name, value]) => `${defaultLabel(name)}: ${fieldText(value)}`),
      A.join(" · ")
    )}
  </span>
)

const CodeCell = (props: CellProps<string>) => <Code>{props.value}</Code>

const MoneyCell = (props: CellProps<UnitCost>) => <TitledText text={formatMoney(props.value)} />

const MoneyTotalCell = (props: CellProps<BigDecimal.BigDecimal>) => formatMoneyTotal(props.value)

const BlankCell = () => <NotSet />

// A required value that is missing: the reason, in ink, on the red-tinted cell the row draws.
const MissingCell = () => cellWords.missing

/**
 * What the mismatch cell takes: what the column expected.
 *
 * @category models
 */
export interface MismatchProps {
  readonly expected: string
}

const MismatchCell = (props: MismatchProps) => (
  <span className="text-destructive">{mismatchSentence(props.expected)}</span>
)

/**
 * What the refused cell takes: why the format could not print the value, and the value as written.
 *
 * @category models
 */
export interface RefusedProps {
  readonly reason: FormatRefusedReason
  readonly text: string
}

const RefusedCell = (props: RefusedProps) => (
  <span className="text-destructive">{`${cellWords.refused[props.reason]}: ${props.text}`}</span>
)

// Exported under the data types' names; declared with a suffix, so no global (Number, Boolean, Date) is shadowed.
export {
  BlankCell as Blank,
  BooleanCell as Boolean,
  CodeCell as Code,
  DateCell as Date,
  DecimalCell as Decimal,
  FieldsCell as Fields,
  FloatCell as Float,
  MismatchCell as Mismatch,
  MissingCell as Missing,
  MoneyCell as Money,
  MoneyTotalCell as MoneyTotal,
  NumberCell as Number,
  RefusedCell as Refused,
  TagCell as Tag,
  TextCell as Text,
  TitledText,
  TimestampCell as Timestamp
}
