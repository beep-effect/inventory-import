/**
 * The words of a column's Format menu: its heading, the column's own drawing, and each choice.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"

import type { DatetimePreset, NumberRatio, NumberScale } from "@beep/table-schema/ValueFormatValues"

/**
 * The Format menu's words, each set once.
 *
 * @category constants
 */
export const formatWords = {
  menu: "Format",
  /** The column drawn as it opened, by its own cell or its own format. */
  default: "Default",
  standard: "Number",
  scale: { Thousands: "Thousands", Millions: "Millions", Billions: "Billions" },
  ratio: { Percentage: "Percent", PerMille: "Per mille", BasisPoints: "Basis points" },
  currency: "Currency",
  currencyCompact: "Currency, short",
  unit: "With its unit",
  standardUnit: "In a unit",
  affix: "With prefix and suffix",
  labels: "As labels",
  duration: "Duration",
  timecode: "Timecode",
  preset: {
    // Relative only within a day of today, as the rule writes it; an older value is written out, so its preview
    // reads as Date does and the words say why.
    DateFormatRelativeToNow: "Relative to today, within a day",
    DateFormatDate: "Date",
    DateFormatYearAndMonth: "Month and year",
    DateFormatDateTime: "Date and time",
    DateFormatDateTimeShort: "Date and time, short",
    DateFormatTime: "Time",
    DateFormatIsoInstant: "ISO 8601"
  },
  /** A pattern's choice: "As dd/MM/yyyy". */
  pattern: "As",
  /** A choice in the column's fixed zone: "Time, in Asia/Tokyo". */
  inZone: "in",
  /** A choice in the zone its row names: "Time, in its zone". */
  inItsZone: "in its zone",
  /** A yes or no in the declared words: "On or Off". */
  or: "or"
} as const satisfies {
  readonly menu: string
  readonly default: string
  readonly standard: string
  readonly scale: R.ReadonlyRecord<NumberScale, string>
  readonly ratio: R.ReadonlyRecord<NumberRatio, string>
  readonly currency: string
  readonly currencyCompact: string
  readonly unit: string
  readonly standardUnit: string
  readonly affix: string
  readonly labels: string
  readonly duration: string
  readonly timecode: string
  readonly preset: R.ReadonlyRecord<DatetimePreset, string>
  readonly pattern: string
  readonly inZone: string
  readonly inItsZone: string
  readonly or: string
}
