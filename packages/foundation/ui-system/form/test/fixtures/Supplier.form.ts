/**
 * A small form the layer's tests are made on, declared as a context's web package declares one: a codec for each
 * field, the rule over two fields, and the record they become. The fixture exercises the form layer independently
 * of the catalog's item editor.
 *
 * - `revision` and `country` have no blank, so a form is never opened without them.
 * - `name`, `leadDays` and `closedOn` are read from typed text, each with its sentence.
 * - `active` and `closedOn` become one `standing`, and a closed supplier cannot be active.
 *
 * @packageDocumentation
 */

import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { across, fieldCodec } from "@inventory/form/Form.rules"

import { $I } from "../../src/internal/identity.ts"

/** The longest name a supplier may have. */
export const maxNameLength = 40

/** The supplier-name filter's empty-value message. */
export const emptySupplierName = { message: "Name is empty. Every supplier needs a name." }
/** The supplier-name filter's length message. */
export const longSupplierName = { message: `Name is longer than ${maxNameLength} characters. Shorten it.` }

const SupplierName = S.String.check(
  S.isMinLength(1, emptySupplierName),
  S.isMaxLength(maxNameLength, longSupplierName)
).pipe($I.annotate("SupplierName", { description: "A supplier name of one to forty characters" }))

const LeadDaysText = S.String.check(S.isPattern(/^\d+$/)).pipe(
  $I.annotate("LeadDaysText", { description: "Lead time as whole days written in digits" })
)

const dateOnly = /^\d{4}-\d{2}-\d{2}$/
const dayMillis = 86_400_000
const firstDay = DateTime.makeUnsafe("0000-01-01").epochMilliseconds / dayMillis
const lastDay = DateTime.makeUnsafe("9999-12-31").epochMilliseconds / dayMillis

const ClosedDate = S.DateTimeUtc.annotate({
  toCodecArbitrary: () =>
    S.link<DateTime.Utc>()(S.Int.check(S.isBetween({ minimum: firstDay, maximum: lastDay })), {
      decode: SchemaGetter.transform((day) => DateTime.makeUnsafe(day * dayMillis)),
      encode: SchemaGetter.transform((date) => date.epochMilliseconds / dayMillis)
    })
})
  .check(
    S.makeFilter((date) => date.epochMilliseconds % dayMillis === 0 && dateOnly.test(DateTime.formatIsoDateUtc(date)), {
      expected: "midnight UTC on a date with a four-digit year"
    })
  )
  .pipe($I.annotate("ClosedDate", { description: "A closure date at midnight UTC" }))

const nameKey = { description: "The name" }
const leadDaysKey = { description: "The lead time, as digits" }
const closedOnKey = { description: "The closed date, as typed" }

const NameField = S.String.annotateKey(nameKey).pipe(
  S.withConstructorDefault(Effect.succeed("")),
  S.decodeTo(SupplierName),
  $I.annotate("NameField", { description: "The name as typed" })
)

const LeadDaysField = fieldCodec(S.Natural)({
  source: S.String.annotateKey(leadDaysKey),
  read: (text) =>
    Str.isEmpty(text)
      ? Result.fail("Lead time is empty. Write it as digits, for example 14.")
      : S.is(LeadDaysText)(text)
        ? Result.succeed(Number(text))
        : Result.fail("Lead time is not a whole number of days. Write it as digits, for example 14."),
  show: (days) => `${days}`
}).pipe($I.annotate("LeadDaysField", { description: "The lead time as typed" }))

const ClosedOnField = fieldCodec(S.Option(ClosedDate))({
  source: S.String.annotateKey(closedOnKey),
  read: (text) =>
    Str.isEmpty(text)
      ? Result.succeed(O.none())
      : DateTime.make(`${text}T00:00:00.000Z`).pipe(
          O.filter((date) => dateOnly.test(text) && DateTime.formatIsoDateUtc(date) === text),
          O.map(O.some),
          Result.fromOption(() => "Closed on is not a date. Write it as year, month and day: 2026-03-04.")
        ),
  show: (closedOn) => O.match(closedOn, { onNone: () => "", onSome: DateTime.formatIsoDateUtc })
}).pipe($I.annotate("ClosedOnField", { description: "The closure date as typed, if given" }))

/** The countries a supplier is in. */
// literal-case: ISO country codes
const Country = S.Literals(["US", "CA"])

const supplierDetails = {
  revision: S.Int.annotateKey({ description: "The revision the form was opened on" }),
  name: SupplierName.annotateKey({ description: "The name" }),
  country: Country.annotateKey({ description: "The country" }),
  leadDays: S.Natural.annotateKey({ description: "The lead time, in days" })
}

const NoClosure = S.Option(ClosedDate).pipe(
  S.refine(O.isNone, { description: "A supplier that has no closure date" }),
  S.annotateKey({ description: "No date until the supplier closes" }),
  S.withConstructorDefault(Effect.succeedNone)
)

const Closure = S.Option(ClosedDate).pipe(
  S.refine(O.isSome, { description: "A supplier with a closure date" }),
  S.annotateKey({ description: "The day the supplier closed" })
)

/**
 * A supplier and its standing as sent from the form
 *
 * **Details**
 *
 * The standing determines whether the closure date is required.
 *
 * @see {@link Supplier.Encoded} for the active, inactive and closed supplier records
 */
export const Supplier = S.Union([
  S.Struct({ ...supplierDetails, standing: S.tag("Active"), closedOn: NoClosure }),
  S.Struct({ ...supplierDetails, standing: S.tag("Inactive"), closedOn: NoClosure }),
  S.Struct({ ...supplierDetails, standing: S.tag("Closed"), closedOn: Closure })
]).pipe(
  $I.annotate("Supplier", { description: "A supplier and its standing as sent from the form" }),
  S.toTaggedUnion("standing")
)

export type Supplier = typeof Supplier.Type

/** What each field reads into, before the two about standing become one value. */
class SupplierFields extends S.Opaque<SupplierFields, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: S.Int.annotateKey({ description: "The revision the form was opened on" }),
    name: NameField.annotateKey(nameKey),
    country: Country.annotateKey({ description: "The country selected" }),
    leadDays: LeadDaysField.annotateKey(leadDaysKey),
    active: S.Boolean.pipe(
      S.annotateKey({ description: "The active choice" }),
      S.withConstructorDefault(Effect.succeed(true))
    ),
    closedOn: ClosedOnField.annotateKey(closedOnKey)
  }).pipe($I.annotate("SupplierFields", { description: "The supplier fields after reading each box" }))
) {}

/**
 * The supplier form from draft text and choices to a submitted supplier
 *
 * **Details**
 *
 * The supplier form's fields read into the {@link Supplier} that is sent. Its encoded side is what the form holds:
 * the text of each box and the choices as they are.
 *
 * @see {@link SupplierForm.Encoded} for draft fields such as `revision` and `name`
 */
export const SupplierForm = SupplierFields.pipe(
  S.decodeTo(
    S.toType(Supplier),
    SchemaTransformation.transform({
      decode: ({ active, closedOn, ...read }: SupplierFields): Supplier =>
        O.match(closedOn, {
          onNone: () => (active ? Supplier.cases.Active.make(read) : Supplier.cases.Inactive.make(read)),
          onSome: (date) => Supplier.cases.Closed.make({ ...read, closedOn: Closure.make(O.some(date)) })
        }),
      encode: ({ standing, ...sent }: Supplier): SupplierFields =>
        SupplierFields.make({ ...sent, active: standing === "Active" })
    })
  ),
  $I.annotate("SupplierForm", {
    description: "The supplier form from draft text and choices to a submitted supplier"
  })
)

/** The supplier the form sends. */
export type SupplierForm = typeof SupplierForm.Type

/** What the supplier form holds as typed: the text of each box and the choices as they are. */
export declare namespace SupplierForm {
  /**
   * The input representation of `SupplierForm`.
   *
   * @see {@link SupplierForm} for the schema that checks draft fields such as `revision` and `name`
   * @category models
   */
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
  /**
   * The input representation of `Supplier`.
   *
   * @see {@link Supplier} for the schema that checks the active, inactive and closed supplier records
   * @category models
   */
  export type Encoded =
    | {
        readonly revision: number
        readonly name: string
        readonly country: "US" | "CA"
        readonly leadDays: number
        readonly standing: "Active"
        readonly closedOn: O.Option<DateTime.Utc>
      }
    | {
        readonly revision: number
        readonly name: string
        readonly country: "US" | "CA"
        readonly leadDays: number
        readonly standing: "Inactive"
        readonly closedOn: O.Option<DateTime.Utc>
      }
    | {
        readonly revision: number
        readonly name: string
        readonly country: "US" | "CA"
        readonly leadDays: number
        readonly standing: "Closed"
        readonly closedOn: O.Option<DateTime.Utc>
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
