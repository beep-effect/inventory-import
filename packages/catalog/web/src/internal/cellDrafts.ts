/**
 * What a dimensions or vendors cell of the file holds, as the fields of the form that fixes it: read from whole JSON,
 * or found piece by piece in a cell that was cut off, so the form opens with what the file says and never empty; and
 * the cell's JSON written back from those fields, as Save writes it. The one thing not to break: nothing here decides
 * a value; the domain's readers check what the form saves (`Dimensions.form.ts`, `Vendors.form.ts`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Tuple from "effect/Tuple"

import { Dimensions } from "@inventory/catalog-contract/Item/values/Dimensions.value"
import { stringify } from "@inventory/ui/Json"

/** The cell's JSON, or nothing where it is not JSON (a cell cut off): then it is read piece by piece. */
const parsed = S.decodeUnknownOption(S.fromJsonString(S.Unknown))
const isObject = (value: unknown): value is Readonly<Record<string, unknown>> => P.isObject(value)

/** A number or text of a parsed cell as the text a field holds; nothing for anything else. */
const textOf = (value: unknown): string => (typeof value === "number" || typeof value === "string" ? `${value}` : "")

/** A number as JSON writes it, or the typed text itself when it is no number (the reader then says what is wrong). */
export const numberOrText = (text: string): number | string => {
  const trimmed = Str.trim(text)
  return Str.isNonEmpty(trimmed) && Number.isFinite(Number(trimmed)) ? Number(trimmed) : trimmed
}

export class DimensionsDraft extends S.Opaque<DimensionsDraft, { readonly brand: unique symbol }>()(
  S.Struct({
    length: S.String.pipe(
      S.annotateKey({ description: "Length as typed or recovered from the file" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    width: S.String.pipe(
      S.annotateKey({ description: "Width as typed or recovered from the file" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    height: S.String.pipe(
      S.annotateKey({ description: "Height as typed or recovered from the file" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    unit: Dimensions.fields.unit.pipe(
      S.annotateKey({ description: "The dimensions unit, cm or in; old cells naming none were read as cm" }),
      S.withConstructorDefault(Effect.succeed("cm" as const))
    )
  }).annotate({ description: "The form fields recovered from a dimensions cell, including a cell cut short" })
) {}
export declare namespace DimensionsDraft {
  export interface Encoded {
    readonly length: string
    readonly width: string
    readonly height: string
    readonly unit: "cm" | "in"
  }
}

/**
 * The dimensions as the brief's JSON text, from the boxes as typed: each box a number when it holds one, and the
 * typed text otherwise, for the reader to say what is wrong with it.
 *
 * @example dimensionsCell({ length: "31.2", width: "41.4", height: "2", unit: "cm" }) // '{"length":31.2,...,"unit":"cm"}'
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

/**
 * Whatever of a dimensions cell can be read: the whole cell when it is JSON, else each measurement found in a cell
 * that was cut off.
 *
 * @example dimensionsDraft('{"length":31.2,"width":41.4,"un') // { length: "31.2", width: "41.4", height: "", unit: "cm" }
 */
export const dimensionsDraft = (text: string): DimensionsDraft =>
  O.match(O.filter(parsed(text), isObject), {
    onSome: (value) =>
      DimensionsDraft.make(
        {
          length: textOf(value["length"]),
          width: textOf(value["width"]),
          height: textOf(value["height"]),
          unit: value["unit"] === "in" ? "in" : "cm"
        },
        { disableChecks: true }
      ),
    onNone: () => {
      let draft: DimensionsDraft = DimensionsDraft.make({})
      for (const key of Tuple.make("length", "width", "height")) {
        O.map(capture(text, new RegExp(`"${key}"\\s*:\\s*"?([^",}\\s]+)`)), (value) => {
          draft = DimensionsDraft.make({ ...draft, [key]: value }, { disableChecks: true })
        })
      }
      O.map(
        O.filter(capture(text, /"unit"\s*:\s*"?([^",}\s]+)/), (unit) => unit === "in"),
        () => {
          draft = DimensionsDraft.make({ ...draft, unit: "in" }, { disableChecks: true })
        }
      )
      return draft
    }
  })

export class VendorDraft extends S.Opaque<VendorDraft, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(
      S.annotateKey({ description: "Vendor name in the form" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    sku: S.String.pipe(
      S.annotateKey({ description: "Vendor's SKU in the form" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    cost: S.String.pipe(
      S.annotateKey({ description: "Vendor's price in the form" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    lead: S.String.pipe(
      S.annotateKey({ description: "Lead time in the form" }),
      S.withConstructorDefault(Effect.succeed(""))
    ),
    preferred: S.Boolean.pipe(
      S.annotateKey({ description: "The file marks this vendor preferred" }),
      S.withConstructorDefault(Effect.succeed(false))
    )
  }).annotate({ description: "A vendor recovered into its complete form, even when its file cell was cut short" })
) {}
export declare namespace VendorDraft {
  export interface Encoded {
    readonly name: string
    readonly sku: string
    readonly cost: string
    readonly lead: string
    readonly preferred: boolean
  }
}

export const emptyVendor = VendorDraft.make({})

const vendorDraft = (value: Readonly<Record<string, unknown>>): VendorDraft =>
  VendorDraft.make(
    {
      name: textOf(value["vendor_name"]),
      sku: textOf(value["vendor_sku"]),
      cost: textOf(value["unit_cost"]),
      lead: textOf(value["lead_time_days"]),
      preferred: value["is_preferred"] === true
    },
    { disableChecks: true }
  )

/** Fields of one vendor recovered from a cell cut short; missing pieces keep their form's starting values. */
const vendorFound = (piece: string): VendorDraft => {
  let draft: VendorDraft = VendorDraft.make(
    {
      preferred: /"is_preferred"\s*:\s*true/.test(piece)
    },
    { disableChecks: true }
  )
  O.map(capture(piece, /"vendor_name"\s*:\s*"([^"]*)/), (name) => {
    draft = VendorDraft.make({ ...draft, name }, { disableChecks: true })
  })
  O.map(capture(piece, /"vendor_sku"\s*:\s*"([^"]*)/), (sku) => {
    draft = VendorDraft.make({ ...draft, sku }, { disableChecks: true })
  })
  O.map(capture(piece, /"unit_cost"\s*:\s*(-?\d+(?:\.\d+)?)/), (cost) => {
    draft = VendorDraft.make({ ...draft, cost: `${Number(cost)}` }, { disableChecks: true })
  })
  O.map(capture(piece, /"lead_time_days"\s*:\s*(-?\d+(?:\.\d+)?)/), (lead) => {
    draft = VendorDraft.make({ ...draft, lead: `${Number(lead)}` }, { disableChecks: true })
  })
  return draft
}

/**
 * Whatever of a vendors cell can be read: every vendor of a cell that is JSON, else each vendor begun in a cell that
 * was cut off, with every field that is there (a value cut short is kept as far as it goes, for the person to finish).
 * At most three, and at most the first marked preferred stays so.
 *
 * @example vendorsDraft('[{"vendor_name":"Keystone Components","vendor_sku":"KE-615') // [{ name: "Keystone Components", sku: "KE-615", ... }]
 */
export const vendorsDraft = (text: string): ReadonlyArray<VendorDraft> => {
  const entries: ReadonlyArray<VendorDraft> = O.match(
    O.filter(parsed(text), (value): value is Array<unknown> => A.isArray(value)),
    {
      onSome: (values) => A.map(A.filter(values, isObject), vendorDraft),
      onNone: () =>
        A.map(A.drop(Str.split(text, "{"), 1), (piece) =>
          O.match(O.filter(parsed(`{${Str.replace(/[\],\s]*$/, "")(piece)}`), isObject), {
            onNone: () => vendorFound(piece),
            onSome: vendorDraft
          })
        )
    }
  )
  const vendors = A.take(
    A.filter(entries, (vendor) => Str.isNonEmpty(vendor.name) || Str.isNonEmpty(vendor.sku)),
    3
  )
  const preferred = A.findFirstIndex(vendors, (vendor) => vendor.preferred)
  return A.map(vendors, (vendor, index) =>
    VendorDraft.make({ ...vendor, preferred: O.contains(preferred, index) }, { disableChecks: true })
  )
}

/**
 * The vendors as the brief's JSON text, from the lines as typed: the name trimmed, an empty SKU or lead time as null,
 * an empty cost left out, and a number where a box holds one (the typed text otherwise, for the reader to refuse).
 */
export const vendorsCell = (lines: ReadonlyArray<VendorDraft.Encoded>): string =>
  stringify(
    A.map(lines, (line) => ({
      vendor_name: Str.trim(line.name),
      vendor_sku: Str.isEmpty(Str.trim(line.sku)) ? null : Str.trim(line.sku),
      ...(Str.isEmpty(Str.trim(line.cost)) ? {} : { unit_cost: numberOrText(line.cost) }),
      lead_time_days: Str.isEmpty(Str.trim(line.lead)) ? null : numberOrText(line.lead),
      is_preferred: line.preferred
    }))
  )
