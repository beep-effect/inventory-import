/**
 * These formatters turn stored item values and raw spreadsheet cells into display text. Keep monetary
 * rounding in the digits so converting through a float cannot change a displayed amount.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import type { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"

/** Regex captures of a decimal cell: the whole text, required whole digits and optional fractional digits. */
const AmountParts = S.Tuple([
  S.String.annotateKey({ description: "The whole matched amount" }),
  S.String.annotateKey({ description: "Whole digits, guaranteed by the reader's expression" }),
  S.OptionFromUndefinedOr(S.String).annotateKey({
    description: "Fractional digits when the amount contains a decimal point"
  })
]).annotate({ description: "A money cell's regex captures; no decimal point means no fractional digits" })
const amountParts = S.decodeUnknownOption(AmountParts)

// How an item's values read on screen, in one place: the Items table, the editor and the review show a cost, the
// dimensions and the vendors the same way. The one thing not to break: nothing here decides anything. Text that is
// not what the field expects comes back as the file has it, so the person sees what is wrong with it.

/**
 * A unit cost as money, from its digits and never through a float: at least two decimals, at most the four an item
 * may have. Text that is not a plain amount stays as it is.
 *
 * @example costText("4.5") // "$4.50"
 * @example costText("1234.0125") // "$1,234.0125"
 * @example costText("TBD") // "TBD"
 */
export const costText = (text: string): string => {
  const parts = amountParts(/^(\d+)(?:\.(\d{1,4}))?$/.exec(Str.trim(text)))
  return O.match(parts, {
    onNone: () => text,
    onSome: ([, whole, fractional]) => {
      const dollars = pipe(whole, Str.replace(/^0+(?=\d)/, ""), Str.replace(/\B(?=(\d{3})+$)/g, ","))
      return O.match(fractional, {
        onNone: () => `$${dollars}.00`,
        onSome: (digits) => `$${dollars}.${Str.padEnd(2, "0")(Str.replace(/0+$/, "")(digits))}`
      })
    }
  })
}

/**
 * An item's unit cost as money: `costText` of its digits.
 *
 * @example costOf(BigDecimal.fromStringUnsafe("4.5")) // "$4.50"
 */
export const costOf = (cost: UnitCost): string => {
  const digits = costDigits(cost)
  return costText(digits)
}

/**
 * A whole-number count with thousands separators, as the Items table shows a quantity. Text that is not a plain whole
 * number stays as it is, so the person sees what is wrong with it.
 *
 * @example countText("3911") // "3,911"
 * @example countText("12.5") // "12.5"
 */
export const countText = (text: string): string => {
  const trimmed = Str.trim(text)
  return /^\d+$/.test(trimmed)
    ? pipe(trimmed, Str.replace(/^0+(?=\d)/, ""), Str.replace(/\B(?=(\d{3})+$)/g, ","))
    : text
}

/**
 * A sum of money to the cent, rounded half up from its digits and never through a float: a stock value, which is a
 * total and not a price. Text that is not a plain amount stays as it is.
 *
 * @example totalText("40259038.2675") // "$40,259,038.27"
 */
export const totalText = (text: string): string => {
  const parts = amountParts(/^(\d+)(?:\.(\d+))?$/.exec(Str.trim(text)))
  return O.match(parts, {
    onNone: () => text,
    onSome: ([, whole, fractional]) => {
      const cents = O.match(fractional, {
        onNone: () => BigInt(whole) * 100n,
        onSome: (fractional) => {
          const decimals = Str.padEnd(3, "0")(fractional)
          return BigInt(`${whole}${Str.slice(0, 2)(decimals)}`) + (Number(decimals[2]) >= 5 ? 1n : 0n)
        }
      })
      const digits = Str.padStart(3, "0")(cents.toString())
      return `$${Str.replace(/\B(?=(\d{3})+$)/g, ",")(Str.slice(0, -2)(digits))}.${Str.slice(-2)(digits)}`
    }
  })
}

/** An item's dimensions as stored: three measurements and their unit. */
export type DimensionsShown = {
  readonly length: number
  readonly width: number
  readonly height: number
  readonly unit: string
}

/**
 * Dimensions in one line, length by width by height with the unit once.
 *
 * @example dimensionsText({ length: 78.8, width: 56.9, height: 2.6, unit: "cm" }) // "78.8 × 56.9 × 2.6 cm"
 */
export const dimensionsText = (dimensions: DimensionsShown): string =>
  `${dimensions.length} × ${dimensions.width} × ${dimensions.height} ${dimensions.unit}`

/** What a vendor line needs to be summed up: its name and whether it is the preferred one. */
export type VendorShown = { readonly name: string; readonly preferred: boolean }

/**
 * An item's vendors in one line: how many, and the preferred one's name. A file's cell that marks more than one
 * preferred names each, so the question about it reads true.
 *
 * @example vendorsText([{ name: "Acme Industrial", preferred: false }, { name: "Summit Polymers", preferred: true }])
 * // "2 · Summit Polymers preferred"
 * @example vendorsText([{ name: "Acme Industrial", preferred: false }]) // "1 · none preferred"
 * @example vendorsText([{ name: "Ridgeline Metals", preferred: true }, { name: "Acme Industrial", preferred: true }])
 * // "2 · Ridgeline Metals and Acme Industrial preferred"
 */
export const vendorsText = (vendors: ReadonlyArray<VendorShown>): string => {
  const preferred = A.map(
    A.filter(vendors, (vendor) => vendor.preferred),
    (vendor) => vendor.name
  )
  const line = A.match(preferred, {
    onEmpty: () => "none preferred",
    onNonEmpty: (names) => {
      const named =
        names.length <= 2
          ? A.join(names, " and ")
          : `${A.join(A.dropRight(names, 1), ", ")} and ${A.lastNonEmpty(names)}`
      return `${named} preferred`
    }
  })
  return `${vendors.length} · ${line}`
}

/** The cell's JSON, or nothing where it is not JSON: the cell then stays as the file has it. */
const parsed = S.decodeUnknownOption(S.fromJsonString(S.Unknown))
const DisplayUnit = S.Unknown.pipe(
  S.decodeTo(
    S.String,
    SchemaTransformation.transform({
      decode: (unit: unknown) => (P.isString(unit) ? unit : "cm"),
      encode: (unit: string): unknown => unit
    })
  ),
  S.withDecodingDefaultTypeKey(Effect.succeed("cm"))
)

const DisplayMeasurement = S.declare(P.isNumber, {
  description: "A JSON number as the file supplied it, including overflow to infinity"
})

class DisplayDimensions extends S.Opaque<DisplayDimensions, { readonly brand: unique symbol }>()(
  S.Struct({
    length: DisplayMeasurement,
    width: DisplayMeasurement,
    height: DisplayMeasurement,
    unit: DisplayUnit
  }).annotate({ description: "Dimensions with numbers and any named unit for display" })
) {}

class DisplayVendor extends S.Opaque<DisplayVendor, { readonly brand: unique symbol }>()(
  S.Struct({
    vendor_name: S.String,
    is_preferred: S.Unknown.pipe(
      S.decodeTo(
        S.Boolean,
        SchemaTransformation.transform({
          decode: (flag: unknown) => flag === true,
          encode: (flag: boolean): unknown => flag
        })
      ),
      S.withDecodingDefaultTypeKey(Effect.succeed(false))
    )
  }).annotate({ description: "A vendor's name and exact preference for display" })
) {}

const DisplayVendors = S.NonEmptyArray(DisplayVendor)

/**
 * A file's dimensions cell (JSON in one cell) as the Items table shows dimensions. A cell that is not three numbers
 * stays as the file has it.
 *
 * @example dimensionsCellText('{"length":97.4,"width":6.9,"height":4.4,"unit":"cm"}') // "97.4 × 6.9 × 4.4 cm"
 */
export const dimensionsCellText = (text: string): string =>
  O.match(S.decodeOption(S.fromJsonString(DisplayDimensions))(text), { onNone: () => text, onSome: dimensionsText })

/**
 * A file's vendors cell (a JSON list in one cell) as the Items table shows vendors. A cell that was cut off says so,
 * with the vendors it names; any other cell that is not a list of named vendors stays as the file has it.
 *
 * @example vendorsCellText('[{"vendor_name":"Acme Industrial","unit_cost":3.35,"is_preferred":true}]')
 * // "1 · Acme Industrial preferred"
 * @example vendorsCellText('[{"vendor_name":"Keystone Components","vendor_sku":"KE-61') // "Cut off · Keystone Components"
 */
export const vendorsCellText = (text: string): string =>
  O.match(
    O.filter(parsed(text), (value): value is Array<unknown> => A.isArray(value)),
    {
      onNone: () => {
        const names = A.getSomes(
          A.map(A.fromIterable(Str.matchAll(/"vendor_name"\s*:\s*"([^"]+)"/g)(text)), (found) =>
            O.fromUndefinedOr(found[1])
          )
        )
        return Str.startsWith("[")(Str.trimStart(text)) && A.isReadonlyArrayNonEmpty(names)
          ? `Cut off · ${A.join(names, ", ")}`
          : text
      },
      onSome: (values) =>
        O.match(S.decodeUnknownOption(DisplayVendors)(values), {
          onNone: () => text,
          onSome: (vendors) =>
            vendorsText(
              A.map(vendors, ({ vendor_name, is_preferred }) => ({
                name: vendor_name,
                preferred: is_preferred
              }))
            )
        })
    }
  )

/**
 * A file's tags cell (values separated by |) with a comma between them.
 *
 * @example tagsCellText("fragile|oversize") // "fragile, oversize"
 */
export const tagsCellText = (text: string): string =>
  pipe(Str.split(text, "|"), A.map(Str.trim), A.filter(Str.isNonEmpty), A.join(", "))
