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

import { $FormId } from "../../src/internal/identity.ts"

const $I = $FormId.create("test/fixtures/Supplier.form")

/** The longest name a supplier may have. */
export const maxNameLength = 40

const SupplierName = S.String.check(
  S.isMinLength(1, { message: "Name is empty. Every supplier needs a name." }),
  S.isMaxLength(maxNameLength, { message: `Name is longer than ${maxNameLength} characters. Shorten it.` })
).pipe($I.annoteSchema("SupplierName", { description: "A supplier name of one to forty characters" }))

const LeadDaysText = S.String.check(S.isPattern(/^\d+$/)).pipe(
  $I.annoteSchema("LeadDaysText", { description: "Lead time as whole days written in digits" })
)

const ClosedDate = S.String.check(S.isPattern(/^\d{4}-\d{2}-\d{2}$/)).pipe(
  $I.annoteSchema("ClosedDate", { description: "A closure date written as year, month and day" })
)

const NameField = S.String.pipe(
  S.withConstructorDefault(Effect.succeed("")),
  S.decodeTo(SupplierName),
  $I.annoteSchema("NameField", { description: "The name as typed" })
)

const LeadDaysField = fieldCodec(S.Natural)({
  read: (text) =>
    Str.isEmpty(text)
      ? Result.fail("Lead time is empty. Write it as digits, for example 14.")
      : S.is(LeadDaysText)(text)
        ? Result.succeed(Number(text))
        : Result.fail("Lead time is not a whole number of days. Write it as digits, for example 14."),
  show: (days) => `${days}`
}).pipe($I.annoteSchema("LeadDaysField", { description: "The lead time as typed" }))

const ClosedOnField = fieldCodec(S.Option(ClosedDate))({
  read: (text) =>
    Str.isEmpty(text)
      ? Result.succeed(O.none())
      : S.is(ClosedDate)(text)
        ? Result.succeed(O.some(text))
        : Result.fail("Closed on is not a date. Write it as year, month and day: 2026-03-04."),
  show: (closedOn) => O.match(closedOn, { onNone: () => "", onSome: identity })
}).pipe($I.annoteSchema("ClosedOnField", { description: "The closure date as typed, if given" }))

/** The countries a supplier is in. */
const Country = S.Literals(["US", "CA"])

const supplierDetails = {
  revision: S.Int.annotateKey({ description: "The revision the form was opened on" }),
  name: SupplierName.annotateKey({ description: "The name" }),
  country: Country.annotateKey({ description: "The country" }),
  leadDays: S.Natural.annotateKey({ description: "The lead time, in days" })
}

const NoClosure = S.Option(ClosedDate).pipe(
  S.refine(O.isNone, $I.annote("NoClosure", { description: "A supplier that has no closure date" })),
  S.annotateKey({ description: "No date until the supplier closes" })
)

const Closure = S.Option(ClosedDate).pipe(
  S.refine(O.isSome, $I.annote("Closure", { description: "A supplier with a closure date" })),
  S.annotateKey({ description: "The day the supplier closed" })
)

/** The supplier as sent, with the closure date governed by its standing. */
export const Supplier = S.Union([
  S.Struct({ ...supplierDetails, standing: S.tag("active"), closedOn: NoClosure }),
  S.Struct({ ...supplierDetails, standing: S.tag("inactive"), closedOn: NoClosure }),
  S.Struct({ ...supplierDetails, standing: S.tag("closed"), closedOn: Closure })
]).pipe(
  $I.annoteSchema("Supplier", { description: "A supplier and its standing as sent from the form" }),
  S.toTaggedUnion("standing")
)

export type Supplier = typeof Supplier.Type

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
  }).pipe($I.annoteSchema("SupplierFields", { description: "The supplier fields after reading each box" }))
) {}

/**
 * The supplier form's fields read into the supplier that is sent. Its encoded side is what the form holds: the text
 * of each box and the choices as they are.
 */
export const SupplierForm = SupplierFields.pipe(
  S.decodeTo(
    S.toType(Supplier),
    SchemaTransformation.transform({
      decode: ({ active, closedOn, ...read }: SupplierFields): Supplier =>
        O.match(closedOn, {
          onNone: () => {
            const closing = NoClosure.make(O.none())
            return active
              ? Supplier.cases.active.make({ ...read, closedOn: closing })
              : Supplier.cases.inactive.make({ ...read, closedOn: closing })
          },
          onSome: (date) => Supplier.cases.closed.make({ ...read, closedOn: Closure.make(O.some(date)) })
        }),
      encode: ({ standing, ...sent }: Supplier): SupplierFields =>
        SupplierFields.make({ ...sent, active: standing === "active" })
    })
  ),
  $I.annoteSchema("SupplierForm", {
    description: "The supplier form from draft text and choices to a submitted supplier"
  })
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
  export type Encoded =
    | {
        readonly revision: number
        readonly name: string
        readonly country: "US" | "CA"
        readonly leadDays: number
        readonly standing: "active"
        readonly closedOn: O.Option<string>
      }
    | {
        readonly revision: number
        readonly name: string
        readonly country: "US" | "CA"
        readonly leadDays: number
        readonly standing: "inactive"
        readonly closedOn: O.Option<string>
      }
    | {
        readonly revision: number
        readonly name: string
        readonly country: "US" | "CA"
        readonly leadDays: number
        readonly standing: "closed"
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
