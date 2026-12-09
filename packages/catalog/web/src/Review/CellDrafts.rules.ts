/**
 * What a dimensions or vendors cell of the file holds, as the fields of the form that fixes it: read from whole JSON,
 * or found piece by piece in a cell that was cut off, so the form opens with what the file says and never empty; and
 * the cell's JSON written back from those fields, as Save writes it. The one thing not to break: nothing here decides
 * a value; the domain's readers check what the form saves (`dimensionsForm`, `vendorsForm`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { UnknownValue } from "@beep/schema/Wire"

import { costDigits } from "@inventory/catalog-contract/Item/values/UnitCost.value"
import {
  parseVendorJson,
  readNumericVendorCost,
  restoreCostTokens,
  vendorCostText
} from "@inventory/catalog-domain/Review/CellReading.rules"
import { stringify } from "@inventory/ui/Json.rules"

import { $I } from "../internal/identity.ts"
import { DimensionsDraft } from "./values/DimensionsDraft.value.ts"
import { VendorDraft } from "./values/VendorDraft.value.ts"

/** The cell's JSON, or nothing where it is not JSON (a cell cut off): then it is read piece by piece. */

const isObject = (value: unknown): value is Readonly<Record<string, unknown>> => P.isObject(value)

/** A number or text of a parsed cell as the text a field holds; nothing for anything else. */
const textOf = (value: unknown): string => (P.isNumber(value) || P.isString(value) ? `${value}` : "")

/**
 * A number as JSON writes it, or the typed text itself when it is no number (the reader then says what is wrong).
 *
 * @category converting
 */
export const numberOrText = (text: string): number | string => {
  const trimmed = Str.trim(text)
  return Str.isNonEmpty(trimmed) && Number.isFinite(Number(trimmed)) ? Number(trimmed) : trimmed
}

/**
 * The dimensions as the brief's JSON text, from the boxes as typed: each box a number when it holds one, and the
 * typed text otherwise, for the reader to say what is wrong with it.
 *
 * **Example** (Encoding edited dimensions for the spreadsheet)
 *
 * ```ts
 * import { dimensionsCell } from "@inventory/catalog-web/Review/CellDrafts.rules"
 *
 * dimensionsCell({ length: "31.2", width: "41.4", height: "2", unit: "cm" }) // => '{"length":31.2,"width":41.4,"height":2,"unit":"cm"}'
 * ```
 *
 * @category formatting
 */
export const dimensionsCell = (boxes: DimensionsDraft.Encoded): string =>
  stringify({
    length: numberOrText(boxes.length),
    width: numberOrText(boxes.width),
    height: numberOrText(boxes.height),
    unit: boxes.unit
  })

const capture: {
  (expression: RegExp): (text: string) => O.Option<string>
  (text: string, expression: RegExp): O.Option<string>
} = dual(2, (text: string, expression: RegExp): O.Option<string> =>
  O.flatMap(O.fromNullOr(expression.exec(text)), (found) => O.fromUndefinedOr(found[1]))
)

const RecoveredText = S.optionalKey(S.Unknown).pipe(
  S.decodeTo(S.String, SchemaTransformation.transform({ decode: textOf, encode: (text: string): unknown => text })),
  S.withDecodingDefaultTypeKey(Effect.succeed(""))
)
const RecoveredUnit = S.optionalKey(S.Unknown).pipe(
  S.decodeTo(
    DimensionsDraft.fields.unit,
    SchemaTransformation.transform({
      decode: (unit) => (unit === "in" ? ("in" as const) : ("cm" as const)),
      encode: (unit) => unit
    })
  ),
  S.withDecodingDefaultTypeKey(Effect.succeed("cm" as const))
)
class RecoveredDimensions extends S.Opaque<RecoveredDimensions, { readonly brand: unique symbol }>()(
  S.Struct({
    length: RecoveredText,
    width: RecoveredText,
    height: RecoveredText,
    unit: RecoveredUnit
  }).pipe(
    $I.annotate("RecoveredDimensions", { description: "Loose JSON fields recovered into dimensions form values" })
  )
) {
  static readonly decodeOption = S.decodeOption(this)
}

/**
 * Whatever of a dimensions cell can be read: the whole cell when it is JSON, else each measurement found in a cell
 * that was cut off.
 *
 * **Example** (Recovering measurements from a truncated cell)
 *
 * ```ts
 * import { DimensionsDraft } from "@inventory/catalog-web/Review/values/DimensionsDraft.value"
 * import { dimensionsDraft } from "@inventory/catalog-web/Review/CellDrafts.rules"
 *
 * dimensionsDraft('{"length":31.2,"width":41.4,"un') // => DimensionsDraft.make({ length: "31.2", width: "41.4", height: "", unit: "cm" })
 * ```
 *
 * @category converting
 */
export const dimensionsDraft = (text: string): DimensionsDraft =>
  UnknownValue.FromJson.decodeUnknownOption(text).pipe(
    O.filter(isObject),
    O.match({
      onSome: (value) =>
        O.match(RecoveredDimensions.decodeOption(value), {
          onNone: () => DimensionsDraft.make({}),
          onSome: (recovered) => DimensionsDraft.make(recovered)
        }),
      onNone: () =>
        DimensionsDraft.make(
          R.getSomes({
            length: capture(text, /"length"\s*:\s*"?([^",}\s]+)/),
            width: capture(text, /"width"\s*:\s*"?([^",}\s]+)/),
            height: capture(text, /"height"\s*:\s*"?([^",}\s]+)/),
            unit: O.filter(capture(text, /"unit"\s*:\s*"?([^",}\s]+)/), (unit): unit is "in" => unit === "in")
          })
        )
    })
  )

const RecoveredPreferred = S.optionalKey(S.Unknown).pipe(
  S.decodeTo(
    S.Boolean,
    SchemaTransformation.transform({ decode: (value) => value === true, encode: (preferred) => preferred })
  ),
  S.withDecodingDefaultTypeKey(Effect.succeed(false))
)
const RecoveredCost = S.optionalKey(S.Unknown).pipe(
  S.decodeTo(
    S.String,
    SchemaTransformation.transform({ decode: vendorCostText, encode: (cost: string): unknown => cost })
  ),
  S.withDecodingDefaultTypeKey(Effect.succeed(""))
)
class RecoveredVendor extends S.Opaque<RecoveredVendor, { readonly brand: unique symbol }>()(
  S.Struct({
    vendor_name: RecoveredText,
    vendor_sku: RecoveredText,
    unit_cost: RecoveredCost,
    lead_time_days: RecoveredText,
    is_preferred: RecoveredPreferred
  }).pipe($I.annotate("RecoveredVendor", { description: "Loose JSON fields recovered into vendor form values" }))
) {
  static readonly decodeOption = S.decodeOption(this)
}

const vendorDraft = (value: Readonly<Record<string, unknown>>): VendorDraft =>
  O.match(RecoveredVendor.decodeOption(value), {
    onNone: () => VendorDraft.empty,
    onSome: (vendor) =>
      VendorDraft.make({
        name: vendor.vendor_name,
        sku: vendor.vendor_sku,
        cost: vendor.unit_cost,
        lead: vendor.lead_time_days,
        preferred: vendor.is_preferred
      })
  })

/** Fields of one vendor recovered from a cell cut short; missing pieces keep their form's starting values. */
const vendorFound = (piece: string): VendorDraft =>
  VendorDraft.make({
    ...R.getSomes({
      name: capture(piece, /"vendor_name"\s*:\s*"([^"]*)/),
      sku: capture(piece, /"vendor_sku"\s*:\s*"([^"]*)/),
      cost: O.orElse(capture(piece, /"unit_cost"\s*:\s*(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/), () =>
        capture(piece, /"unit_cost"\s*:\s*"([^"]*)/)
      ),
      lead: O.map(capture(piece, /"lead_time_days"\s*:\s*(-?\d+(?:\.\d+)?)/), (value) => `${Number(value)}`)
    }),
    preferred: /"is_preferred"\s*:\s*true/.test(piece)
  })

/**
 * Whatever of a vendors cell can be read: every vendor of a cell that is JSON, else each vendor begun in a cell that
 * was cut off, with every field that is there (a value cut short is kept as far as it goes, for the person to finish).
 * At most three, and at most the first marked preferred stays so.
 *
 * **Example** (Recovering a partially typed vendor SKU)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { vendorsDraft } from "@inventory/catalog-web/Review/CellDrafts.rules"
 *
 * const vendors = vendorsDraft('[{"vendor_name":"Keystone Components","vendor_sku":"KE-615')
 * A.map(vendors, ({ name, sku }) => [name, sku])
 * // => [["Keystone Components", "KE-615"]]
 * ```
 *
 * @category converting
 */
export const vendorsDraft = (text: string): ReadonlyArray<VendorDraft> => {
  const entries: ReadonlyArray<VendorDraft> = parseVendorJson(text).pipe(
    O.filter((value): value is Array<unknown> => A.isArray(value)),
    O.match({
      onSome: (values) => A.map(A.filter(values, isObject), vendorDraft),
      onNone: () =>
        A.map(A.drop(Str.split(text, "{"), 1), (piece) =>
          parseVendorJson(`{${Str.replace(/[\],\s]*$/, "")(piece)}`).pipe(
            O.filter(isObject),
            O.match({
              onNone: () => vendorFound(piece),
              onSome: vendorDraft
            })
          )
        )
    })
  )
  const vendors = A.take(
    A.filter(entries, (vendor) => Str.isNonEmpty(vendor.name) || Str.isNonEmpty(vendor.sku)),
    3
  )
  const preferred = A.findFirstIndex(vendors, (vendor) => vendor.preferred)
  return A.map(vendors, (vendor, index) =>
    VendorDraft.make(Struct.assign(vendor, { preferred: O.contains(preferred, index) }))
  )
}

/**
 * The vendors as the brief's JSON text, from the lines as typed: the name trimmed, an empty SKU or lead time as null,
 * an empty cost left out, and exact numeric digits for an amount (the typed text otherwise, for the reader to refuse).
 *
 * @category formatting
 */
export const vendorsCell = (lines: ReadonlyArray<VendorDraft.Encoded>): string =>
  restoreCostTokens(
    stringify(
      A.map(lines, (line) => ({
        vendor_name: Str.trim(line.name),
        vendor_sku: Str.isEmpty(Str.trim(line.sku)) ? null : Str.trim(line.sku),
        ...(Str.isEmpty(Str.trim(line.cost))
          ? {}
          : {
              unit_cost: O.match(readNumericVendorCost(Str.trim(line.cost)), {
                onNone: () => Str.trim(line.cost),
                onSome: (amount) => [costDigits(amount)]
              })
            }),
        lead_time_days: Str.isEmpty(Str.trim(line.lead)) ? null : numberOrText(line.lead),
        is_preferred: line.preferred
      }))
    )
  )
