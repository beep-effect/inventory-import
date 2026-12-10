/**
 * These formatters turn stored item values and raw spreadsheet cells into display text. Keep monetary
 * rounding in the digits so converting through a float cannot change a displayed amount.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"
import { UnknownValue } from "@beep/schema/Wire"

import type { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import { costText } from "@inventory/catalog-domain/Review/ValueText.rules"

import { $I } from "../internal/identity.ts"

/**
 * An item's unit cost as money: `costText` of its digits.
 *
 * **Example** (Displaying a fractional dollar amount)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { UnitCost } from "@inventory/catalog-contract/Item/values/UnitCost.value"
 * import { costOf } from "@inventory/catalog-web/Items/ItemText.rules"
 *
 * costOf(await Effect.runPromise(S.decodeEffect(UnitCost)("4.5")))
 * // => "$4.50"
 * ```
 *
 * @category formatting
 */
export const costOf = (cost: UnitCost): string => {
  const digits = costDigits(cost)
  return costText(digits)
}

/**
 * An item's dimensions as stored: three measurements and their unit.
 *
 * @category models
 */
export type DimensionsShown = {
  readonly length: number
  readonly width: number
  readonly height: number
  readonly unit: string
}

/**
 * Dimensions in one line, length by width by height with the unit once.
 *
 * **Example** (Dimensions in one line, length by width by height with the unit once)
 *
 * ```ts
 * import { dimensionsText } from "@inventory/catalog-web/Items/ItemText.rules"
 *
 * dimensionsText({ length: 78.8, width: 56.9, height: 2.6, unit: "cm" }) // => "78.8 × 56.9 × 2.6 cm"
 * ```
 *
 * @category formatting
 */
export const dimensionsText = (dimensions: DimensionsShown): string =>
  `${dimensions.length} × ${dimensions.width} × ${dimensions.height} ${dimensions.unit}`

/**
 * What a vendor line needs to be summed up: its name and whether it is the preferred one.
 *
 * @category models
 */
export type VendorShown = { readonly name: string; readonly preferred: boolean }

/**
 * An item's vendors in one line: how many, and the preferred one's name. A file's cell that marks more than one
 * preferred names each, so the question about it reads true.
 *
 * **Example** (An item's vendors in one line: how many, and the preferred one's name)
 *
 * ```ts
 * import { vendorsText } from "@inventory/catalog-web/Items/ItemText.rules"
 *
 * vendorsText([{ name: "Acme Industrial", preferred: false }]) // => "1 · none preferred"
 * ```
 *
 * **Example** (Naming the preferred vendor among two suppliers)
 *
 * ```ts
 * import { vendorsText } from "@inventory/catalog-web/Items/ItemText.rules"
 *
 * vendorsText([{ name: "Acme Industrial", preferred: false }, { name: "Summit Polymers", preferred: true }])
 * // => "2 · Summit Polymers preferred"
 * ```
 *
 * **Example** (Showing both names when the file marks two vendors preferred)
 *
 * ```ts
 * import { vendorsText } from "@inventory/catalog-web/Items/ItemText.rules"
 *
 * vendorsText([{ name: "Ridgeline Metals", preferred: true }, { name: "Acme Industrial", preferred: true }])
 * // => "2 · Ridgeline Metals and Acme Industrial preferred"
 * ```
 *
 * @category formatting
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
  }).pipe($I.annotate("DisplayDimensions", { description: "Dimensions with numbers and any named unit for display" }))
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
  }).pipe($I.annotate("DisplayVendor", { description: "A vendor's name and exact preference for display" }))
) {}

const DisplayVendors = S.NonEmptyArray(DisplayVendor).pipe(
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

/**
 * A file's dimensions cell (JSON in one cell) as the Items table shows dimensions. A cell that is not three numbers
 * stays as the file has it.
 *
 * **Example** (Showing dimensions and their common unit)
 *
 * ```ts
 * import { dimensionsCellText } from "@inventory/catalog-web/Items/ItemText.rules"
 *
 * dimensionsCellText('{"length":97.4,"width":6.9,"height":4.4,"unit":"cm"}') // => "97.4 × 6.9 × 4.4 cm"
 * ```
 *
 * @category formatting
 */
export const dimensionsCellText = (text: string): string =>
  O.match(S.decodeOption(S.fromJsonString(DisplayDimensions))(text), { onNone: () => text, onSome: dimensionsText })

/**
 * A file's vendors cell (a JSON list in one cell) as the Items table shows vendors. A cell that was cut off says so,
 * with the vendors it names; any other cell that is not a list of named vendors stays as the file has it.
 *
 * **Example** (Identifying a truncated vendor record)
 *
 * ```ts
 * import { vendorsCellText } from "@inventory/catalog-web/Items/ItemText.rules"
 *
 * vendorsCellText('[{"vendor_name":"Keystone Components","vendor_sku":"KE-61') // => "Cut off · Keystone Components"
 * ```
 *
 * **Example** (Reading the preferred vendor from a spreadsheet cell)
 *
 * ```ts
 * import { vendorsCellText } from "@inventory/catalog-web/Items/ItemText.rules"
 *
 * vendorsCellText('[{"vendor_name":"Acme Industrial","unit_cost":3.35,"is_preferred":true}]')
 * // => "1 · Acme Industrial preferred"
 * ```
 *
 * @category formatting
 */
export const vendorsCellText = (text: string): string =>
  UnknownValue.FromJson.decodeUnknownOption(text).pipe(
    O.filter((value): value is Array<unknown> => A.isArray(value)),
    O.match({
      onNone: () => {
        const names = A.filterMap(
          A.fromIterable(Str.matchAll(/"vendor_name"\s*:\s*"([^"]+)"/g)(text)),
          Filter.fromPredicateOption((found) => O.fromUndefinedOr(found[1]))
        )
        return Str.startsWith("[")(Str.trimStart(text)) && A.isReadonlyArrayNonEmpty(names)
          ? `Cut off · ${A.join(names, ", ")}`
          : text
      },
      onSome: (values) =>
        O.match(DisplayVendors.decodeUnknownOption(values), {
          onNone: () => text,
          onSome: (vendors) =>
            vendorsText(
              A.map(vendors, ({ vendor_name, is_preferred }) => ({
                name: vendor_name,
                preferred: is_preferred
              }))
            )
        })
    })
  )

/**
 * A file's tags cell (values separated by |) with a comma between them.
 *
 * **Example** (Displaying a pipe-separated tag list)
 *
 * ```ts
 * import { tagsCellText } from "@inventory/catalog-web/Items/ItemText.rules"
 *
 * tagsCellText("fragile|oversize") // => "fragile, oversize"
 * ```
 *
 * @category formatting
 */
export const tagsCellText = (text: string): string =>
  pipe(Str.split(text, "|"), A.map(Str.trim), A.filter(Str.isNonEmpty), A.join(", "))
