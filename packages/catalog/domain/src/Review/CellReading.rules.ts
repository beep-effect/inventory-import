/**
 * How one cell of a file is read: a cost, a count, a day, a size, the vendors, the tags, and the other readings a
 * cell may have. These keep their trims and case changes on purpose: here a trimmed or re-cased value is a proposal
 * the person sees as before and after, never a silent decode.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as Data from "effect/Data"
import * as DateTime from "effect/DateTime"
import * as Filter from "effect/Filter"
import { dual, flow, identity } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as Match from "effect/Match"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { JSONScanner } from "jsonc-parser"
import { createScanner } from "jsonc-parser"

import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import { MeasurementKey, RowReason } from "@inventory/catalog-contract/Import/values/RowReason.value"
import { Count, maxCount } from "@inventory/catalog-contract/Item/values/Count.value"
import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { IsoDate, isoDate } from "@inventory/catalog-contract/Item/values/IsoDate.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { discontinuedOn, isActive } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { UnitCost, costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { Uom } from "@inventory/catalog-contract/Item/values/Uom.value"
import { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"
import { categoryFromWord, categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"

import { $I } from "../internal/identity.ts"

/**
 * The text of an empty cell, and of a cell its row ends before: a row of a CSV may stop short of the last column, and
 * what it leaves out reads as empty, as a spreadsheet shows it. It is also the text of a value an item leaves out.
 *
 * @category constants
 */
export const emptyText = ""

/**
 * The text a pattern's group found, or none for a group the text left out (an optional part, as the decimals of
 * "12"): a regular expression's match holds `undefined` there, read here once as an Option.
 */
const groupAt: {
  (index: number): (found: RegExpMatchArray) => O.Option<string>
  (found: RegExpMatchArray, index: number): O.Option<string>
} = dual(2, (found: RegExpMatchArray, index: number): O.Option<string> => O.fromUndefinedOr(found[index]))

/**
 * A value an item may leave out, as the text a file's cell holds: its text, or an empty cell.
 */
const asCellText = (value: O.Option<string>): string => O.match(value, { onNone: () => emptyText, onSome: identity })

/**
 * A cost written as plain digits ("12.33", "9.3", "4") as the decimal string an item stores, read from the digits and
 * never through a float: leading zeros and trailing decimal zeros dropped, so "012.50" and "12.5" are one cost. None
 * for anything else: a "$", a comma, a sign, a word or a fifth decimal is the review's to ask about.
 *
 * **Example** (Normalize trailing decimal zeros)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { readDecimal } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * readDecimal("12.50")
 * // => O.some("12.5")
 * ```
 *
 * **Example** (Reject a comma as the decimal separator)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { readDecimal } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * readDecimal("35,82")
 * // => O.none()
 * ```
 *
 * @category converting
 */
export const readDecimal = (text: string): O.Option<string> => O.map(readUnitCost(text), costDigits)

/**
 * The cost a cell of digits says, or none, keeping whole amounts at scale zero.
 *
 * **Example** (Keep a whole cost at scale zero)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { readUnitCost } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * const cost = readUnitCost("1200")
 * O.map(cost, (amount) => amount.scale) // => O.some(0)
 * ```
 *
 * **Example** (Read decimal cost from its digits)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as BigDecimal from "effect/BigDecimal"
 * import { readUnitCost } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * const cost = readUnitCost("12.50")
 * O.map(cost, BigDecimal.format) // => O.some("12.5")
 * ```
 *
 * @category converting
 */
export const readUnitCost = (text: string): O.Option<UnitCost> =>
  O.map(UnitCost.decodeOption(Str.trim(text)), (cost) => {
    const normalized = BigDecimal.normalize(cost)
    return normalized.scale < 0 ? BigDecimal.scale(normalized, 0) : BigDecimal.make(normalized.value, normalized.scale)
  })

const isCountText = S.is(S.String.check(S.isPattern(/^\d{1,12}$/)))

/**
 * A whole number written as plain digits ("120"), or none. A comma or a point is never read here: "1,200" and
 * "12.5" are the review's to ask about.
 *
 * **Example** (Read a whole-number count)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { readCount } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * readCount("120")
 * // => O.some(120)
 * ```
 *
 * **Example** (Reject a fractional count)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { readCount } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * readCount("12.5")
 * // => O.none()
 * ```
 *
 * @category converting
 */
export const readCount = (text: string): O.Option<number> => {
  const trimmed = Str.trim(text)
  return isCountText(trimmed) ? O.some(Number(trimmed)) : O.none()
}

/**
 * An ISO calendar date (`2026-03-04`) as UTC midnight, or none. The review proposes ISO dates for other spellings and
 * asks which one when the text has two readings (03/04/2026).
 *
 * **Example** (Keep an ISO calendar date)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 * import { readDate } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * O.map(readDate("2026-03-04"), DateTime.formatIso)
 * // => O.some("2026-03-04T00:00:00.000Z")
 * ```
 *
 * **Example** (Reject an ambiguous slash date)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { readDate } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * readDate("03/04/2026")
 * // => O.none()
 * ```
 *
 * @category converting
 */
export const readDate = (text: string): O.Option<IsoDate> => IsoDate.decodeOption(Str.trim(text))

/**
 * Whether the text is one of the listed categories, exactly as listed.
 *
 * @category predicates
 */
export const isCategory = (text: string): boolean => O.isSome(categoryFromWord(text))
/**
 * Whether the text is one of the listed units of measure, exactly as listed.
 *
 * @category predicates
 */
export const isUom = Uom.is

/**
 * A category as people write it, reduced to the list's own form: lower case, hyphens for spaces and underscores.
 *
 * @category converting
 */
export const categoryKey = (text: string): string => Str.replace(/[\s_]+/g, "-")(Str.toLowerCase(Str.trim(text)))
/**
 * A category without its hyphens and its plural s, so "Finished Good" meets "finished-goods".
 *
 * @category converting
 */
export const categoryStem = (text: string): string => Str.replace(/s$/, "")(Str.replaceAll("-", "")(categoryKey(text)))

const trueWords: ReadonlyArray<string> = ["true", "yes", "y", "1", "t"]
const falseWords: ReadonlyArray<string> = ["false", "no", "n", "0", "f"]

/**
 * "true" or "false" for a word that can only mean one of them ("Yes", "Y", "1", "TRUE"), or none.
 *
 * @category converting
 */
// literal-case: These strings are the written Boolean data read from a spreadsheet cell.
export const booleanWord = (text: string): O.Option<"true" | "false"> => {
  const key = Str.toLowerCase(Str.trim(text))
  return A.contains(trueWords, key)
    ? O.some("true" as const)
    : A.contains(falseWords, key)
      ? O.some("false" as const)
      : O.none()
}

/**
 * Tags as an item stores them, in one cell: split at "|", trimmed, lower case, each once, empty ones dropped.
 *
 * **Example** (Collapse duplicate tags across case and spacing)
 *
 * ```ts
 * import { canonicalTags } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * canonicalTags("Metal|metal| METAL")
 * // => "metal"
 * ```
 *
 * @category converting
 */
export const canonicalTags = (text: string): string =>
  A.join(
    A.dedupe(
      A.filter(
        A.map(Str.split("|")(text), (tag) => Str.toLowerCase(Str.trim(tag))),
        Str.isNonEmpty
      )
    ),
    "|"
  )

/**
 * The tags a cell lists, split at "|", the empty ones dropped.
 *
 * @category converting
 */
export const tagsOf = (text: string): ReadonlyArray<string> => A.filter(Str.split("|")(text), Str.isNonEmpty)

// The dimensions cell as the file writes it: JSON with the brief's own keys. Each measurement may be missing here, an
// Option once decoded, so the review can say which one is, instead of only "not readable".
const DimensionsCell = S.fromJsonString(
  S.Struct({
    length: S.OptionFromOptionalKey(S.Finite),
    width: S.OptionFromOptionalKey(S.Finite),
    height: S.OptionFromOptionalKey(S.Finite),
    unit: S.OptionFromOptionalKey(S.String)
  })
).pipe(
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema),
    encodeOption: S.encodeOption(schema)
  }))
)
type DimensionsCell = typeof DimensionsCell.Type
declare namespace DimensionsCell {
  /** The dimensions cell as the JSON text the file writes. */
  export type Encoded = string
}

const numericToken = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?$/
const NumericVendorCost = S.Tuple([S.String.check(S.isPattern(numericToken))]).pipe(
  withStatics((schema) => ({
    is: S.is(schema)
  }))
)

// An intermediate one-element tuple holds the exact number token without confusing it with a quoted cost.
// A real array in a cost field stays invalid: its leading false keeps it distinct from the intermediate tuple.
const protectCostTokens = (text: string): string =>
  rewriteCostTokens({
    text,
    replace: (scanner) => {
      const start = scanner.getTokenOffset()
      const end = scanner.getPosition()
      if (text[start] === "[") {
        scanner.scan()
        const empty = text[scanner.getTokenOffset()] === "]"
        scanner.setPosition(end)
        return O.some([end, empty ? "[false" : "[false,"])
      }
      const token = Str.slice(start, end)(text)
      return numericToken.test(token) ? O.some([end, `["${token}"]`]) : O.none()
    }
  })

/**
 * Restore the intermediate numeric tuples in an encoded vendors cell to their original JSON number tokens.
 *
 * @category converting
 */
export const restoreCostTokens = (text: string): string =>
  rewriteCostTokens({
    text,
    replace: (scanner) => {
      if (text[scanner.getTokenOffset()] !== "[") return O.none()
      scanner.scan()
      if (text[scanner.getTokenOffset()] !== '"') return O.none()
      const digits = scanner.getTokenValue()
      scanner.scan()
      return numericToken.test(digits) && text[scanner.getTokenOffset()] === "]"
        ? O.some([scanner.getPosition(), digits])
        : O.none()
    }
  })

const rewriteCostTokens = ({
  text,
  replace
}: {
  readonly text: string
  readonly replace: (scanner: JSONScanner) => O.Option<readonly [end: number, token: string]>
}): string => {
  function* parts() {
    const scanner = createScanner(text, true)
    let previousEnd = 0
    for (scanner.scan(); scanner.getTokenOffset() < text.length; scanner.scan()) {
      if (text[scanner.getTokenOffset()] !== '"' || scanner.getTokenValue() !== "unit_cost") continue
      scanner.scan()
      if (text[scanner.getTokenOffset()] !== ":") continue
      scanner.scan()
      const start = scanner.getTokenOffset()
      const replacement = replace(scanner)
      if (O.isSome(replacement)) {
        const [end, token] = replacement.value
        yield Str.slice(previousEnd, start)(text) + token
        previousEnd = end
      }
    }
    yield Str.slice(previousEnd)(text)
  }
  return A.join(A.fromIterable(parts()), "")
}

// One vendor as the file writes it, in the brief's own keys. A cost is a JSON number there, or the same digits in
// quotes ("7.50"): both are read from the digits by `readDecimal`, so a quoted cost is not a cell "cut off". A name or
// a cost left out is an Option once decoded. A vendor SKU and a lead time keep null apart from a key left out, because
// `withPreferred` gives the cell back as it was written but for the one flag it changes.
class VendorCell extends S.Opaque<VendorCell, { readonly brand: unique symbol }>()(
  S.Struct({
    vendor_name: S.OptionFromOptionalKey(S.String),
    vendor_sku: S.String.pipe(S.NullOr, S.OptionFromOptionalKey),
    unit_cost: S.OptionFromOptionalKey(S.Union([NumericVendorCost, S.String])),
    lead_time_days: S.Finite.pipe(S.NullOr, S.OptionFromOptionalKey),
    is_preferred: S.OptionFromOptionalKey(S.Boolean)
  }).pipe($I.annotate("VendorCell", { description: "The optional vendor fields read from a spreadsheet cell." }))
) {}
const VendorJson = S.String.pipe(
  S.decodeTo(UnknownValue.FromJson, {
    decode: SchemaGetter.transform(protectCostTokens),
    encode: SchemaGetter.transform(restoreCostTokens)
  }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)
const VendorsCell = VendorJson.pipe(
  S.decodeTo(S.Array(VendorCell)),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema),
    encodeOption: S.encodeOption(schema)
  }))
)

/**
 * Recover a vendor JSON cell for editing, retaining the spelling of each numeric cost.
 *
 * @category converting
 */
export const parseVendorJson = (text: string): O.Option<unknown> => VendorJson.decodeUnknownOption(text)

/**
 * Recover a vendor cost from a parsed cell for the editor, using the digits the file supplied.
 *
 * @category converting
 */
export const vendorCostText = (value: unknown): string =>
  NumericVendorCost.is(value) ? value[0] : typeof value === "string" ? value : emptyText

/**
 * Read a nonempty numeric cost token as an exact amount, including plain decimal and exponent spellings.
 *
 * @category converting
 */
export const readNumericVendorCost = (token: string): O.Option<UnitCost> => {
  const decimal = O.map(BigDecimal.fromString(token), BigDecimal.normalize)
  const bounded = O.filter(decimal, ({ scale }) => Num.between(scale, { minimum: -11, maximum: 4 }))
  return O.flatMap(bounded, flow(BigDecimal.format, readUnitCost))
}

export type Read<A> = Data.TaggedEnum<{
  readonly Ok: { readonly value: A }
  readonly Bad: { readonly reason: RowReason }
}>

/**
 * A value of a cell that holds JSON, read.
 *
 * @category models
 */
export type ReadOk<A> = Data.TaggedEnum.Value<Read<A>, "Ok">

interface ReadOfAny extends Data.TaggedEnum.WithGenerics<1> {
  readonly taggedEnum: Read<this["A"]>
}

/**
 * The constructors, guards and matcher of `Read`.
 *
 * @category models
 */
export const Read = Data.taggedEnum<ReadOfAny>()

// Taken out of the enum once: every cell of a file that holds JSON is read through these.
const { Bad: makeBad, Ok: makeOk } = Read
const isOk = Read.$is("Ok")
const ok = <A>(value: A): Read<A> => makeOk({ value })
const bad = <A>(reason: RowReason): Read<A> => makeBad({ reason })

/**
 * True when a cell was read: its value is there, and no sentence. Read by its case, so the review and the forms tell
 * a reading apart the one way.
 *
 * **Example** (Recognize a complete set of measurements)
 *
 * ```ts
 * import { readDimensions } from "@inventory/catalog-domain/Review/CellReading.rules"
 * import { wasRead } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * const measured = readDimensions('{"length":31.2,"width":41.4,"height":2,"unit":"cm"}')
 * wasRead(measured) // => true
 * ```
 *
 * @category predicates
 */
export const wasRead = <A>(read: Read<A>): read is ReadOk<A> => isOk(read)

/**
 * The most characters of a value a sentence says back. A longer one is cut there, and its length said.
 *
 * @category constants
 */
export const maxSaid = 80

/**
 * A count as a sentence says it: "5,000".
 *
 * @category constants
 */
export const wholeNumber = new Intl.NumberFormat("en-US")

/**
 * A value as a sentence says it back, in two parts: the text, whole or cut to its first `maxSaid` characters with
 * "…", and after it how long the whole value is, empty when nothing was cut. A reason names the value without
 * carrying it: a cell of thousands of characters would otherwise make a reason no store can write. Characters are
 * counted as a store counts them (UTF-16 units, as `Schema.isMaxLength` does), and the cut never leaves half of a
 * character that takes two.
 *
 * **Example** (Keep short text and count the full length of long text)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { saidParts } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * saidParts("BLT-0042") // => { text: "BLT-0042", length: "" }
 * const long = saidParts(Str.repeat("x", 5000))
 * Str.endsWith("…")(long.text) // => true
 * long.length // => " (5,000 characters)"
 * ```
 *
 * @category formatting
 */
export const saidParts = (value: string): { readonly text: string; readonly length: string } => {
  if (value.length <= maxSaid) return { text: value, length: "" }
  const head = Str.takeLeft(maxSaid)(value)
  // A character past U+FFFF is two units, the first from D800 to DBFF: one left alone at the cut is dropped.
  const whole = /[\uD800-\uDBFF]$/.test(head) ? Str.takeLeft(maxSaid - 1)(value) : head
  return { text: `${whole}…`, length: ` (${wholeNumber.format(value.length)} characters)` }
}

/**
 * A value in quotes, as a sentence says it back: a long one cut, with its length after the closing quote.
 *
 * **Example** (Put the character count outside the quotes)
 *
 * ```ts
 * import * as Str from "effect/String"
 * import { said } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * said("12 boxes") // => '"12 boxes"'
 * Str.endsWith('…" (5,000 characters)')(said(Str.repeat("x", 5000))) // => true
 * ```
 *
 * @category formatting
 */
export const said = (value: string): string => {
  const parts = saidParts(value)
  return `"${parts.text}"${parts.length}`
}

/**
 * A value as a comparison of Items and the file says it: in curly quotes, a long one cut with its length after the
 * closing quote, or the word "empty" for an empty value.
 *
 * **Example** (Quote the compared cell text)
 *
 * ```ts
 * import { compared } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * compared("Oak Foam Insert XL")
 * // => "“Oak Foam Insert XL”"
 * ```
 *
 * **Example** (Describe an empty cell)
 *
 * ```ts
 * import { compared } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * compared("")
 * // => "empty"
 * ```
 *
 * @category formatting
 */
export const compared = (value: string): string => {
  if (Str.isEmpty(value)) return "empty"
  const parts = saidParts(value)
  return `“${parts.text}”${parts.length}`
}

/**
 * A value with no quotes around it, as a sentence names a SKU or a vendor: a long one cut, with its length.
 *
 * @category formatting
 */
export const named = (value: string): string => {
  const parts = saidParts(value)
  return `${parts.text}${parts.length}`
}

/** What is wrong with a dimensions cell that lacks a measurement: the measurements it lacks, by name. */
const missingMeasurements = (cell: DimensionsCell): Read<O.Option<Dimensions>> => {
  const missing = A.filter(MeasurementKey.literals, (key) => O.isNone(cell[key]))
  return A.isReadonlyArrayNonEmpty(missing)
    ? bad(RowReason.cases.MissingMeasurements.make({ missing }))
    : bad(RowReason.cases.UnreadableDimensions.make({}))
}

/**
 * The dimensions a cell holds: none for an empty cell, the three measurements and their unit, or what is wrong, in a
 * sentence that names the missing measurement.
 *
 * **Example** (Name the missing measurement)
 *
 * ```ts
 * import { wasRead } from "@inventory/catalog-domain/Review/CellReading.rules"
 * import { readDimensions } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * const read = readDimensions('{"length":31.2,"width":41.4,"unit":"cm"}')
 * read._tag // => "Bad"
 * !wasRead(read) && read.reason._tag === "MissingMeasurements" && read.reason.missing // => ["height"]
 * ```
 *
 * @category converting
 */
export const readDimensions = (text: string): Read<O.Option<Dimensions>> => {
  if (Str.isEmpty(Str.trim(text))) return ok(O.none())
  const cell = DimensionsCell.decodeUnknownOption(text)
  if (O.isNone(cell)) {
    return bad(RowReason.cases.UnreadableDimensions.make({}))
  }
  const { length, width, height, unit } = cell.value
  const measured = O.all({ length, width, height })
  if (O.isNone(measured)) return missingMeasurements(cell.value)
  const sizes = measured.value
  if (sizes.length <= 0 || sizes.width <= 0 || sizes.height <= 0) {
    return bad(RowReason.cases.NonpositiveMeasurement.make({}))
  }
  // A cell that names no unit is read in centimetres, as before the unit was a column of its own.
  return O.match(unit, {
    onNone: () => ok(O.some(Dimensions.make({ ...sizes, unit: "cm" }))),
    onSome: (written) =>
      written === "cm" || written === "in"
        ? ok(O.some(Dimensions.make({ ...sizes, unit: written })))
        : bad(RowReason.cases.InvalidDimensionUnit.make({ cell: written }))
  })
}

/**
 * The vendors a cell holds: none for an empty cell, up to three with a name and a cost each, or what is wrong, in a
 * sentence. More than one preferred vendor is read here and asked about by the review (`preferredCount`).
 *
 * @category converting
 */
export const readVendors = (text: string): Read<ReadonlyArray<Vendor>> => {
  if (Str.isEmpty(Str.trim(text))) return ok([])
  const cell = VendorsCell.decodeUnknownOption(text)
  if (O.isNone(cell)) return bad(RowReason.cases.UnreadableVendors.make({}))
  if (cell.value.length > 3) return bad(RowReason.cases.TooManyVendors.make({ count: cell.value.length }))
  const read = Iterable.map(cell.value, (vendor, index): Result.Result<Vendor, RowReason> => {
    const position = index + 1
    const given = vendor.vendor_name.pipe(O.map(Str.trim), O.filter(Str.isNonEmpty))
    if (O.isNone(given)) return Result.fail(RowReason.cases.VendorNameMissing.make({ position }))
    const name = given.value
    const written = vendor.unit_cost
    if (O.isNone(written)) return Result.fail(RowReason.cases.VendorCostMissing.make({ position, name }))
    const spelling = vendorCostText(written.value)
    const cost = typeof written.value === "string" ? readUnitCost(spelling) : readNumericVendorCost(spelling)
    if (O.isNone(cost)) {
      return Result.fail(RowReason.cases.VendorCostInvalid.make({ position, name, written: spelling }))
    }
    const lead = O.flatMap(vendor.lead_time_days, O.fromNullOr)
    const wrongLead = O.filter(lead, (days) => !Number.isInteger(days) || days < 0)
    if (O.isSome(wrongLead)) {
      return Result.fail(RowReason.cases.VendorLeadInvalid.make({ position, name, days: wrongLead.value }))
    }
    // The stored item's `Count` caps a lead time too: a row past it cannot be stored, so it is refused here, in review.
    const overCap = O.filter(lead, (days) => !Count.is(days))
    if (O.isSome(overCap)) {
      return Result.fail(
        RowReason.cases.VendorLeadTooLong.make({ position, name, days: overCap.value, maximum: maxCount })
      )
    }
    return Result.succeed(
      Vendor.make({
        vendorName: name,
        vendorSku: O.flatMap(vendor.vendor_sku, O.fromNullOr),
        unitCost: cost.value,
        leadTimeDays: lead,
        isPreferred: O.contains(vendor.is_preferred, true)
      })
    )
  })
  return Result.match(Result.all(read), { onFailure: (message) => bad<ReadonlyArray<Vendor>>(message), onSuccess: ok })
}

/**
 * The vendors cell again with only the vendor at `keep` preferred: one reading of a cell that marks several.
 *
 * @category converting
 */
export const withPreferred = (input: { readonly text: string; readonly keep: number }): O.Option<string> =>
  O.flatMap(VendorsCell.decodeUnknownOption(input.text), (cell) =>
    VendorsCell.encodeOption(
      A.map(cell, (vendor, index) =>
        VendorCell.make(Struct.assign(vendor, { is_preferred: O.some(index === input.keep) }))
      )
    )
  )

/**
 * An item's values as the text a file's cells would hold, field by field: what a stored item is compared with a row
 * in, and shown beside it.
 *
 * **Example** (Render missing text as empty and join stored tags)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
 * import { itemText } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * const item = Effect.runSync(S.decodeEffect(ItemFields)({
 *   sku: "BLT-0008", name: "Steel bolt", category: "Components", uom: "EA",
 *   unitCost: "1.25", quantityOnHand: 8, description: null, reorderPoint: null, stocking: { kind: "Active" },
 *   lotTracked: false, tags: ["fragile", "imported"], firstReceivedOn: null, dimensions: null, vendors: []
 * }))
 * const text = itemText(item)
 *
 * text.description // => ""
 * text.tags // => "fragile|imported"
 * ```
 *
 * @category converting
 */
export const itemText = (item: ItemFields): R.ReadonlyRecord<Field, string> => ({
  sku: item.sku,
  name: item.name,
  description: asCellText(item.description),
  category: categoryWords[item.category],
  uom: item.uom,
  unitCost: costDigits(item.unitCost),
  quantityOnHand: `${item.quantityOnHand}`,
  reorderPoint: item.reorderPoint.pipe(
    O.map((point) => `${point}`),
    asCellText
  ),
  isActive: `${isActive(item.stocking)}`,
  lotTracked: `${item.lotTracked}`,
  tags: A.join(item.tags, "|"),
  firstReceivedOn: item.firstReceivedOn.pipe(O.map(DateTime.formatIsoDateUtc), asCellText),
  discontinuedOn: discontinuedOn(item.stocking).pipe(O.map(DateTime.formatIsoDateUtc), asCellText),
  dimensions: item.dimensions.pipe(
    O.flatMap((sizes) =>
      DimensionsCell.encodeOption({
        length: O.some(sizes.length),
        width: O.some(sizes.width),
        height: O.some(sizes.height),
        unit: O.some(sizes.unit)
      })
    ),
    asCellText
  ),
  vendors: A.isReadonlyArrayEmpty(item.vendors)
    ? emptyText
    : asCellText(
        VendorsCell.encodeOption(
          A.map(item.vendors, (vendor) =>
            VendorCell.make({
              vendor_name: O.some(vendor.vendorName),
              vendor_sku: vendor.vendorSku,
              unit_cost: NumericVendorCost.makeOption([costDigits(vendor.unitCost)]),
              lead_time_days: vendor.leadTimeDays,
              is_preferred: O.some(vendor.isPreferred)
            })
          )
        )
      )
})

const monthNames = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

const monthOf = (word: string): number => {
  const at = A.findFirstIndex(monthNames, (name) => Str.startsWith(name)(Str.toLowerCase(word)))
  return O.isSome(at) && word.length >= 3 ? at.value + 1 : 0
}

const fullYear = (text: string): number => (text.length === 2 ? 2000 + Number(text) : Number(text))

export type DateReadings = Data.TaggedEnum<{
  readonly None: {}
  readonly DayFirst: { readonly date: IsoDate }
  readonly MonthFirst: { readonly date: IsoDate }
  readonly Both: { readonly dayFirst: IsoDate; readonly monthFirst: IsoDate }
}>

/**
 * The constructors, guards and matcher of `DateReadings`.
 *
 * @category models
 */
export const DateReadings = Data.taggedEnum<DateReadings>()

const readingsOf = (input: {
  readonly dayFirst: O.Option<IsoDate>
  readonly monthFirst: O.Option<IsoDate>
}): DateReadings =>
  O.match(input.dayFirst, {
    onNone: () =>
      O.match(input.monthFirst, {
        onNone: () => DateReadings.None(),
        onSome: (date) => DateReadings.MonthFirst({ date })
      }),
    onSome: (dayFirst) =>
      O.match(input.monthFirst, {
        onNone: () => DateReadings.DayFirst({ date: dayFirst }),
        onSome: (monthFirst) => DateReadings.Both({ dayFirst, monthFirst })
      })
  })

const dateGroups = (pattern: RegExp) =>
  Filter.fromPredicateOption((text: string) =>
    O.flatMap(Str.match(pattern)(text), (parts) => O.all([groupAt(parts, 1), groupAt(parts, 2), groupAt(parts, 3)]))
  )

const writtenDate = ({
  day,
  month,
  year
}: {
  readonly day: string
  readonly month: string
  readonly year: string
}): DateReadings =>
  readingsOf({
    dayFirst: isoDate({ year: Number(year), month: monthOf(month), day: Number(day) }),
    monthFirst: O.none()
  })

const readDateGroups = Match.type<string>().pipe(
  Match.whenFilter(dateGroups(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/), ([first, second, yearText]) => {
    const a = Number(first)
    const b = Number(second)
    const year = fullYear(yearText)
    return readingsOf({
      dayFirst: isoDate({ year, month: b, day: a }),
      monthFirst: a === b ? O.none() : isoDate({ year, month: a, day: b })
    })
  }),
  Match.whenFilter(dateGroups(/^(\d{1,2})[\s-]+([a-z]+)\.?,?[\s-]+(\d{4})$/i), ([day, month, year]) =>
    writtenDate({ day, month, year })
  ),
  Match.whenFilter(dateGroups(/^([a-z]+)\.?\s+(\d{1,2}),?\s+(\d{4})$/i), ([month, day, year]) =>
    writtenDate({ day, month, year })
  ),
  Match.orElse(() => DateReadings.None())
)

/**
 * The readings of a date written another way than year-month-day: one for "4 Mar 2026", "Jun 19, 2024" or
 * "13/04/2026", two for "03/04/2026" (day first, then month first), none for text that is not a date. A two-digit
 * year is read as 20xx.
 *
 * **Example** (Distinguish an unambiguous date from two readings)
 *
 * ```ts
 * import { DateReadings, dateReadings } from "@inventory/catalog-domain/Review/CellReading.rules"
 *
 * DateReadings.$is("DayFirst")(dateReadings("13/04/2026")) // => true
 * DateReadings.$is("Both")(dateReadings("03/04/2026")) // => true
 * ```
 *
 * @category converting
 */
export const dateReadings = (text: string): DateReadings => readDateGroups(Str.trim(text))

/**
 * True for a date in numbers whose year has two digits ("13/04/98"): which century it means is a guess.
 *
 * @category predicates
 */
export const twoDigitYear = (text: string): boolean => /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2}$/.test(Str.trim(text))

/**
 * Digits grouped in thousands by commas, with a point for decimals: "1,250" or "12,000.5".
 *
 * @category constants
 */
export const thousandsComma = /^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/
/**
 * One comma between digits: "35,82" or "2,5".
 *
 * @category constants
 */
export const decimalComma = /^\d+,\d+$/
