/**
 * The English a person reads for each reason on an import row.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { Book, Catalog, ParameterContext, ParameterGiven } from "@beep/locale/Catalog"
import * as English from "@beep/locale/English"

import { Field, fieldLabels } from "../values/Field.value.ts"
import { ComparedValue } from "./values/ComparedValue.value.ts"
import { MeasurementKey, RowLocation, RowReason } from "./values/RowReason.value.ts"

/** Each reason in English, with the values its case supplies. */
export const english = {
  NoColumn: "The file has no column for {$field}.",
  Missing: "{$field} is empty.",
  DiscontinuedImplicit:
    "Discontinued on {$date}, yet Active is empty, which means true. A discontinued item is not active.",
  DiscontinuedActive: "Discontinued on {$date}, yet Active is true. A discontinued item is not active.",
  Spaces: "{$field} {$cell} has spaces around it.",
  InvalidSku: "SKU {$cell} is not three capital letters, a hyphen and four digits, like BLT-0042.",
  LongName: "Name is {$length} characters long. A name has at most {$maximum}.",
  InvalidCategory: "Category {$cell} is not one of the {$count :integer useGrouping=never} categories.",
  InvalidUnit: "Unit of measure {$cell} is not one of {$units}.",
  NegativeCost: "Unit cost {$cell} is below zero. A cost is 0 or more.",
  CostPrecision: "Unit cost {$cell} has more than 4 decimals.",
  InvalidCost: "Unit cost {$cell} is not an amount in dollars written as digits.",
  FractionalCount: "{$field} {$cell} is not a whole number.",
  NegativeCount: "{$field} {$cell} is below zero.",
  InvalidCount: "{$field} {$cell} is not a whole number written as digits.",
  InvalidBoolean: "{$field} {$cell} is not true or false.",
  InvalidTags: "Tags {$cell} are not lower case, each once.",
  ImpossibleDay: "{$field} {$cell} is not a day on the calendar.",
  ShortYear: "{$field} “{$raw}” has a two-digit year; type it as year-month-day.",
  InvalidDay: "{$field} {$cell} is not written as year-month-day.",
  UnreadableDimensions: "Dimensions cannot be read: the cell is cut off or is not length, width, height and unit.",
  MissingMeasurements: "Dimensions has no {$missing}. Give all three measurements together, or none.",
  NonpositiveMeasurement: "Dimensions has a measurement that is not above zero.",
  InvalidDimensionUnit: "Dimensions has the unit {$cell}, not cm or in.",
  UnreadableVendors: "Vendors cannot be read: the cell is cut off or is not a list of vendors.",
  TooManyVendors: "Vendors lists {$count :integer useGrouping=never} vendors. An item has at most 3.",
  VendorNameMissing: "Vendor {$position} has no name.",
  VendorCostMissing: "Vendor {$position} ({$name}) has no unit cost.",
  VendorCostInvalid: "Vendor {$position} ({$name}) has the unit cost {$written}, not 0 or more with up to 4 decimals.",
  VendorLeadInvalid: "Vendor {$position} ({$name}) has the lead time {$days}, not a whole number of days.",
  VendorLeadTooLong:
    "Vendors: Vendor {$position} ({$name}) has the lead time {$days} days. A lead time is at most {$maximum} days.",
  PreferredVendors: "{$names} An item has at most one.",
  SkuInUse: "SKU {$sku} is already there: an item your organization has uses it.",
  CopyOfRows: "This row is a copy of row {$rivals}.",
  ClashingRows: "SKU {$sku} is also on row {$rivals} with different values. Keep one row, or leave one out.",
  StoredDiffers:
    "SKU {$sku} is already there with other values: {$differences}. Keep the stored item, or replace it with this row.",
  LeftOut: "You left this row out.",
  KeptCopy: "This row is a copy of row {$kept}, which was kept. It is left out.",
  KeptClash: "SKU {$sku} is also on row {$kept} with different values. Row {$kept} was kept, so this row is left out.",
  PreviouslyImported: "This row was imported from this file earlier.",
  KeptStored: "SKU {$sku} is already there with other values. You kept the stored item.",
  AlreadyThere: "SKU {$sku} is already there. It is skipped, not changed.",
  UnreadableValue: "A value could not be read."
} satisfies Catalog<typeof RowReason>

const fieldBook = {
  cases: Field,
  en: fieldLabels satisfies Catalog<typeof Field>,
  es: {},
  "es-MX": {}
} satisfies Book<typeof Field>

const comparisonBook = {
  cases: ComparedValue,
  en: {
    Empty: "empty",
    Yes: "Yes",
    No: "No",
    Text: "{$text}",
    Dollars: "{$amount}",
    Quantity: "{$count} {$unit}"
  } satisfies Catalog<typeof ComparedValue>,
  es: {},
  "es-MX": {},
  parameters: {
    amount: ({ value, formatters }) => formatters.money(value, "USD"),
    count: ({ value, formatters }) => formatters.count(value)
  }
} satisfies Book<typeof ComparedValue>

const Detail = S.TaggedUnion({
  Clipped: { excerpt: S.String, length: S.Natural },
  MoreRows: { first: S.String, remaining: S.Natural },
  UnlabeledRow: { rowNumber: S.Natural },
  LabeledRow: { rowNumber: S.Natural, label: S.String },
  Measurement: { key: MeasurementKey },
  AnotherMissing: { first: S.String, next: S.String },
  VendorNames: { count: S.Natural, names: S.String },
  Difference: { field: Field, stored: S.String, file: S.String }
}).annotate({ description: "One part of a row reason" })

const details = {
  cases: Detail,
  en: {
    Clipped: "{$excerpt} ({$length} characters)",
    MoreRows: "{$first} and {$remaining} more",
    UnlabeledRow: "{$rowNumber :integer useGrouping=never}",
    LabeledRow: "{$rowNumber :integer useGrouping=never} · {$label}",
    Measurement:
      ".input {$key :string}\n.match $key\nlength {{length}}\nwidth {{width}}\nheight {{height}}\n* {{measurement}}",
    AnotherMissing: "{$first} and no {$next}",
    VendorNames: "{$count :integer useGrouping=never} vendors are marked preferred ({$names}).",
    Difference: "{$field} is {$stored} in Items, {$file} in this file"
  } satisfies Catalog<typeof Detail>,
  es: {},
  "es-MX": {},
  parameters: {
    field: ({ value, say }) => say(value, fieldBook),
    length: ({ value, formatters }) => formatters.count(value),
    remaining: ({ value, formatters }) => formatters.count(value)
  }
} satisfies Book<typeof Detail>

/** A long value keeps its original length. The excerpt ends on a whole character. */
export const excerpt = (input: ParameterGiven<string> & { readonly quotes: readonly [string, string] }): string => {
  const { value, quotes, say } = input
  if (value.length <= 80) return `${quotes[0]}${value}${quotes[1]}`
  const head = Str.takeLeft(80)(value)
  const whole = /[\uD800-\uDBFF]$/.test(head) ? Str.takeLeft(79)(value) : head
  return say(Detail.cases.Clipped.make({ excerpt: `${quotes[0]}${whole}…${quotes[1]}`, length: value.length }), details)
}

const unquoted = (given: ParameterGiven<string>): string => excerpt({ ...given, quotes: ["", ""] })
const location = (given: ParameterGiven<RowLocation>): string => {
  const { rowNumber, label } = given.value
  const value = O.match(label, {
    onNone: () => given.say(Detail.cases.UnlabeledRow.make({ rowNumber }), details),
    onSome: (label) => given.say(Detail.cases.LabeledRow.make({ rowNumber, label }), details)
  })
  return unquoted({ ...given, value })
}
const compared = (given: ParameterContext & { readonly value: ComparedValue }): string =>
  ComparedValue.guards.Empty(given.value)
    ? given.say(given.value, comparisonBook)
    : excerpt({ ...given, value: given.say(given.value, comparisonBook), quotes: ["“", "”"] })

/** The reason catalog with the field labels, quoted cells and exact amounts its messages use. */
export const rowReasons = {
  cases: RowReason,
  en: english,
  es: {},
  "es-MX": {},
  parameters: {
    field: ({ value, say }) => say(value, fieldBook),
    cell: (given) => excerpt({ ...given, quotes: ['"', '"'] }),
    date: unquoted,
    name: unquoted,
    written: unquoted,
    sku: unquoted,
    kept: location,
    length: ({ value }) => String(value),
    maximum: ({ value }) => String(value),
    days: ({ value }) => String(value),
    units: ({ value }) => A.join(value, ", "),
    missing: ({ value, say }) => {
      const [first, ...rest] = A.map(value, (key) => say(Detail.cases.Measurement.make({ key }), details))
      return A.reduce(rest, first, (first, next) => say(Detail.cases.AnotherMissing.make({ first, next }), details))
    },
    names: (given) =>
      given.say(
        Detail.cases.VendorNames.make({
          count: given.value.length,
          names: A.join(
            A.map(given.value, (value) => unquoted({ ...given, value })),
            ", "
          )
        }),
        details
      ),
    rivals: (given) => {
      const first = A.join(
        A.map(given.value.places, (value) => location({ ...given, value })),
        ", "
      )
      return given.value.remaining > 0
        ? given.say(Detail.cases.MoreRows.make({ first, remaining: given.value.remaining }), details)
        : first
    },
    differences: (given) =>
      A.join(
        A.map(given.value, (difference) =>
          given.say(
            Detail.cases.Difference.make({
              field: difference.field,
              stored: compared({ ...given, value: difference.stored }),
              file: compared({ ...given, value: difference.file })
            }),
            details
          )
        ),
        "; "
      )
  }
} satisfies Book<typeof RowReason>

/** Formatters for the English Review screen and its stored outcomes. */
export const englishReviewFormatters = English.formatters
/** Words for the current English Review surface. */
export const englishWords = English.words

/** Render a reason for the English review and for an outcome written as English. */
export const englishReason = englishWords.say(rowReasons)
