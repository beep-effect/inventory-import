/**
 * A small form the layer's tests are made on, declared as a context's web package declares one: a codec for each
 * field, the rule over two fields, and the record they become. It stands in for the item editor of the experiment
 * (`effect-tanstack-react-form`), whose readers are the catalog's and stay with it (goals/forms, step 6).
 *
 * - `revision` and `country` have no blank, so a form is never opened without them.
 * - `name`, `leadDays` and `closedOn` are read from typed text, each with its sentence.
 * - `active` and `closedOn` become one `standing`, and a closed supplier cannot be active.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { across, fieldCodec } from "@inventory/form/Form"

/** The longest name a supplier may have. */
export const maxNameLength = 40

/** The name as typed, 1 to 40 characters. */
export const NameField = fieldCodec(S.String)({
  read: (text) =>
    Str.isEmpty(text)
      ? Result.fail("Name is empty. Every supplier needs a name.")
      : text.length > maxNameLength
        ? Result.fail(`Name is longer than ${maxNameLength} characters. Shorten it.`)
        : Result.succeed(text),
  show: identity
})

/** The lead time, a whole number of days: an empty box is refused, never read as 0. */
export const LeadDaysField = fieldCodec(S.Int)({
  read: (text) =>
    Str.isEmpty(text)
      ? Result.fail("Lead time is empty. Write it as digits, for example 14.")
      : /^\d+$/.test(text)
        ? Result.succeed(Number(text))
        : Result.fail("Lead time is not a whole number of days. Write it as digits, for example 14."),
  show: (days) => `${days}`
})

/** The day the supplier closed, when it has; none when the box is empty. */
export const ClosedOnField = fieldCodec(S.Option(S.String))({
  read: (text) =>
    Str.isEmpty(text)
      ? Result.succeed(O.none())
      : /^\d{4}-\d{2}-\d{2}$/.test(text)
        ? Result.succeed(O.some(text))
        : Result.fail("Closed on is not a date. Write it as year, month and day: 2026-03-04."),
  show: (closedOn) => O.match(closedOn, { onNone: () => "", onSome: identity })
})

/** The countries a supplier is in. */
const Country = S.Literals(["US", "CA"])

/** A supplier as it is sent: its standing worked out from the two boxes about it. */
export class Supplier extends S.Opaque<Supplier, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: S.Int.annotateKey({ description: "The revision the form was opened on" }),
    name: S.String.annotateKey({ description: "The name" }),
    country: Country.annotateKey({ description: "The country" }),
    leadDays: S.Int.annotateKey({ description: "The lead time, in days" }),
    standing: S.Literals(["active", "inactive", "closed"]).annotateKey({ description: "Whether it is bought from" }),
    closedOn: S.Option(S.String).annotateKey({ description: "The day it closed, when it has" })
  })
) {}

/** What each field reads into, before the two about standing become one value. */
class SupplierFields extends S.Opaque<SupplierFields, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: S.Int.annotateKey({ description: "The revision the form was opened on" }),
    name: NameField.annotateKey({ description: "The name" }),
    country: Country.annotateKey({ description: "The country selected" }),
    leadDays: LeadDaysField.annotateKey({ description: "The lead time, as digits" }),
    active: S.Boolean.pipe(
      S.annotateKey({ description: "The active choice" }),
      S.withConstructorDefault(Effect.succeed(true))
    ),
    closedOn: ClosedOnField.annotateKey({ description: "The closed date, as typed" })
  })
) {}

/**
 * The supplier form's fields read into the supplier that is sent. Its encoded side is what the form holds: the text
 * of each box and the choices as they are.
 */
export const SupplierForm = SupplierFields.pipe(
  S.decodeTo(
    Supplier,
    SchemaTransformation.transform({
      decode: ({ active, ...read }: SupplierFields): Supplier.Encoded => ({
        ...read,
        standing: O.match(read.closedOn, { onNone: () => (active ? "active" : "inactive"), onSome: () => "closed" })
      }),
      encode: ({ standing, ...sent }: Supplier.Encoded): SupplierFields =>
        SupplierFields.make({ ...sent, active: standing === "active" })
    })
  )
)

/** The supplier the form sends. */
export type SupplierForm = typeof SupplierForm.Type

/** What the supplier form holds as typed: the text of each box and the choices as they are. */
export declare namespace SupplierForm {
  export interface Encoded {
    readonly revision: number
    readonly name: string
    readonly country: "US" | "CA"
    readonly leadDays: string
    readonly active: boolean
    readonly closedOn: string
  }
}

/** What the supplier form holds as typed. */
export type SupplierValues = SupplierForm.Encoded

/** `Supplier` as it is encoded. */
export declare namespace Supplier {
  export interface Encoded {
    readonly revision: number
    readonly name: string
    readonly country: "US" | "CA"
    readonly leadDays: number
    readonly standing: "active" | "inactive" | "closed"
    readonly closedOn: O.Option<string>
  }
}

/** The rule over two fields: read from what was typed, so it is said with the fields' own problems. */
export const supplierAcross = [
  across<SupplierValues>()("active", ({ active, closedOn }) =>
    active && Str.isNonEmpty(closedOn)
      ? O.some("A closed supplier cannot be active. Switch Active off, or clear the closed date.")
      : O.none()
  )
]
