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
import type { WordsShape } from "@beep/locale/Words"

import { $I } from "../internal/identity.ts"
import { Field, fieldLabels } from "../values/Field.value.ts"
import { CaseText, CellExcerpt, storedText } from "./values/CellExcerpt.value.ts"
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
  NotListed: { count: S.Natural },
  MoreRows: { first: S.String, remaining: S.Natural },
  UnlabeledRow: { rowNumber: S.Natural },
  LabeledRow: { rowNumber: S.Natural, label: S.String },
  Measurement: { key: MeasurementKey },
  AnotherMissing: { first: S.String, next: S.String },
  VendorNames: { count: S.Natural, names: S.String },
  Difference: { field: Field, stored: S.String, file: S.String }
}).pipe($I.annotate("RowReasonDetail", { description: "One part of a row reason" }))

const details = {
  cases: Detail,
  en: {
    NotListed:
      ".input {$count :integer useGrouping=never}\n.match $count\n1 {{1 more problem is not listed here.}}\n* {{{$count} more problems are not listed here.}}",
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

const excerptStart = (value: string): string => {
  const head = Str.takeLeft(80)(value)
  return /[\uD800-\uDBFF]$/.test(head) ? Str.takeLeft(79)(value) : head
}

/** A long value keeps its original length. The excerpt ends on a whole character. */
export const excerpt = (input: ParameterGiven<CaseText> & { readonly quotes: readonly [string, string] }): string => {
  const { value, quotes, say } = input
  const text = storedText(value)
  if (typeof text === "string") return `${quotes[0]}${text}${quotes[1]}`
  return say(
    Detail.cases.Clipped.make({ excerpt: `${quotes[0]}${text.prefix}…${quotes[1]}`, length: text.length }),
    details
  )
}

const unquoted = (given: ParameterGiven<CaseText>): string => excerpt({ ...given, quotes: ["", ""] })
const location = (given: ParameterGiven<RowLocation>): string => {
  const { rowNumber, label } = given.value
  const value = O.match(label, {
    onNone: () => given.say(Detail.cases.UnlabeledRow.make({ rowNumber }), details),
    onSome: (label) => {
      const prefix = typeof label === "string" ? label : label.prefix
      const place = given.say(Detail.cases.LabeledRow.make({ rowNumber, label: prefix }), details)
      return typeof label === "string"
        ? place
        : CellExcerpt.make({ prefix: excerptStart(place), length: place.length - prefix.length + label.length })
    }
  })
  return unquoted({ ...given, value })
}
const compared = (given: ParameterContext & { readonly value: ComparedValue }): string => {
  if (ComparedValue.guards.Text(given.value)) return excerpt({ ...given, value: given.value.text, quotes: ["“", "”"] })
  return ComparedValue.guards.Empty(given.value)
    ? given.say(given.value, comparisonBook)
    : excerpt({ ...given, value: given.say(given.value, comparisonBook), quotes: ["“", "”"] })
}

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

/** The catalogs used when rendering this case and its nested parameters. */
export const rowReasonBooks = { rowReasons, fieldBook, comparisonBook, details }

/** The maximum rendered length of a stored result reason, in UTF-16 units. */
export const maxReason = 4000

/**
 * The most characters of one sentence a reason keeps whole when its sentences do not all fit. Far under `maxReason`,
 * so the first sentence is always said, whole or by its start.
 *
 * @category constants
 */
export const maxSentence = 600

/**
 * A row's reasons as the one reason a plan holds: joined by a space, and never past `maxReason` nor blank, whatever
 * the review said. The review keeps each sentence short (`said` in `CellReading.rules.ts`), so in practice they all
 * fit and the reason is every one of them; this holds the bound where the plan is made, so a confirm cannot fail on
 * the length of a reason. Where they do not all fit, a sentence longer than `maxSentence` is said by its start, ending
 * "…" (the start of the sentence, not of a value, so no length is given), and a sentence that would then still pass the
 * bound is left off, with every one after it, and the reason ends by saying how many.
 *
 * **Example** (Joining two row reasons)
 *
 * ```ts
 * import { englishWords, fitReasonText } from "@inventory/catalog-contract/Import/RowReason.catalog"
 *
 * const fit = fitReasonText(englishWords)
 * fit(["Name is empty.", 'Category "Misc" is not one of the 5 categories.'])
 * // => 'Name is empty. Category "Misc" is not one of the 5 categories.'
 * ```
 *
 * @category formatting
 */
export const fitReasonText =
  (words: WordsShape) =>
  (reasons: ReadonlyArray<string>): string => {
    const notListed = (count: number): string => words.say(Detail.cases.NotListed.make({ count }), details)
    return A.match(
      A.filter(reasons, (text) => /\S/.test(text)),
      {
        onEmpty: () => words.say(RowReason.cases.UnreadableValue.make({}), rowReasons),
        onNonEmpty: (sentences) => {
          const whole = A.join(sentences, " ")
          if (whole.length <= maxReason) return whole
          const short = A.map(sentences, (sentence) =>
            sentence.length <= maxSentence ? sentence : `${excerptStart(sentence)}…`
          )
          const shortened = A.join(short, " ")
          if (shortened.length <= maxReason) return shortened
          // Some sentence is left off, so the reason ends with the count: its room is kept free of every sentence.
          const room = maxReason - notListed(short.length).length - 1
          const kept = A.reduce(short, { text: "", taken: 0, full: false }, (held, sentence, index) => {
            if (held.full) return held
            const next = Str.isEmpty(held.text) ? sentence : `${held.text} ${sentence}`
            return next.length <= room ? { text: next, taken: index + 1, full: false } : { ...held, full: true }
          })
          return `${kept.text} ${notListed(short.length - kept.taken)}`
        }
      }
    )
  }
