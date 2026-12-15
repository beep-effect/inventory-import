// THE EXAMPLE RECORD. A neutral record with one field of each kind the reader and the review handle: a name (text), a
// code (the key a second import is matched by), a quantity (a number), a unit (one of a list), a price (money), a date
// and a note (free text). It is the thing the import brings in and the Records page lists. A brief's own thing replaces
// it in one pass: rename it, change its fields, and change the rules in RecordImport.ts. The one thing not to break:
// every value is read from the text as written (money from the digits, a date only when it has one reading), never
// through a float or a guess.
import { Array as Arr, Option, Record as Rec, Result, Schema, String as Str } from "effect"
import { instant, personName } from "./Described.ts"

/**
 * The units a record's quantity may be counted in: the list the unit column is checked against. A unit not on it is
 * a decision for the person; another spelling of a listed unit is a proposal they accept or reject.
 */
export const units = ["Each", "Box", "Kilogram", "Liter", "Meter", "Hour"] as const

/** A unit from the list (`units`). */
export const Unit = Schema.Literals(units).annotate({
  description: "A unit from the list a quantity is counted in",
  examples: ["Each"]
})
/** The decoded value of `Unit`: a unit from the list. */
export type Unit = typeof Unit.Type

/** The most a quantity may be: twelve digits before the point, so it stays exact in JavaScript. */
export const maxQuantity = 999_999_999_999

/** The most whole cents a price may hold: 13 digits of dollars, so the cents stay an exact integer in JavaScript. */
export const maxPriceCents = 99_999_999_999_999

/**
 * What one record needs before it can be stored. A row of the file becomes this only when every required value was
 * read without a doubt; the server decodes each row through it again before writing.
 */
export const RecordFields = Schema.Struct({
  code: Schema.NonEmptyString.annotate({
    description: "The record's code, unique in its organization",
    examples: ["BRK-040"]
  }),
  name: Schema.NonEmptyString.annotate({
    description: "The record's name, as people look it up",
    examples: ["Steel bracket 40 mm"]
  }),
  quantity: Schema.Finite.annotate({ description: "How many, in the record's unit", examples: [120] }),
  unit: Unit,
  priceCents: Schema.NullOr(Schema.Int).annotate({
    description: "Whole cents, read from the digits; null for none",
    examples: [235]
  }),
  date: Schema.String.annotate({ description: "An ISO date (2026-03-04)", format: "date", examples: ["2026-03-02"] }),
  note: Schema.NullOr(Schema.String).annotate({ description: "Free text; null for none", examples: ["Second shelf"] })
}).annotate({ identifier: "RecordFields", description: "What one record needs before it can be stored" })
/** The decoded value of `RecordFields`: what one record needs before it can be stored. */
export type RecordFields = typeof RecordFields.Type

/** A record as stored for one organization. */
export const StoredRecord = Schema.Struct({
  id: Schema.String.annotate({ description: "The record's id, given when the import created it" }),
  ...RecordFields.fields,
  createdAt: instant("When the import created the record"),
  createdBy: personName("Who confirmed the import that created the record"),
  revision: Schema.Int.annotate({
    description:
      "1 as the import created it, one more after each edit. An edit names the revision it was made on, and a " +
      "take-back of the import removes only records still at 1",
    examples: [1]
  })
}).annotate({ identifier: "StoredRecord", description: "A record as stored for one organization" })
/** The decoded value of `StoredRecord`: a record as stored for one organization. */
export type StoredRecord = typeof StoredRecord.Type

/**
 * What a person sends to change one record: every value it should have afterwards, and the revision they saw. The
 * code is not among them: it is the record's identity, the key a second import of the same file is matched by. An
 * edit made on an older revision is refused instead of overwriting a change the person did not see.
 */
export const RecordEdit = Schema.Struct({
  revision: Schema.Int.check(Schema.isGreaterThanOrEqualTo(1))
    .annotate({ description: "The revision the person was looking at when they made the change", examples: [1] })
    .annotateKey({ messageMissingKey: "Send the revision of the record the change was made on." }),
  name: Schema.NonEmptyString.check(Schema.isMaxLength(500))
    .annotate({ description: "The record's name, as people look it up", examples: ["Steel bracket 40 mm"] })
    .annotateKey({ messageMissingKey: "Give the record a name." }),
  quantity: Schema.Finite.check(Schema.isGreaterThanOrEqualTo(0), Schema.isLessThanOrEqualTo(maxQuantity))
    .annotate({ description: "How many, in the record's unit", examples: [120] })
    .annotateKey({ messageMissingKey: "Give the quantity." }),
  unit: Unit.annotateKey({ messageMissingKey: "Choose the unit the quantity is counted in." }),
  priceCents: Schema.NullOr(
    Schema.Int.check(Schema.isGreaterThanOrEqualTo(0), Schema.isLessThanOrEqualTo(maxPriceCents))
  )
    .annotate({ description: "Whole cents, read from the digits; null when the record has no price", examples: [235] })
    .annotateKey({ messageMissingKey: "Give the price in cents, or null for none." }),
  date: Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/))
    .annotate({ description: "An ISO date (2026-03-04)", examples: ["2026-03-02"] })
    .annotateKey({ messageMissingKey: "Give the date." }),
  note: Schema.NullOr(Schema.String.check(Schema.isMaxLength(32767)))
    .annotate({ description: "Free text about the record; null for none", examples: ["Second shelf"] })
    .annotateKey({ messageMissingKey: "Give a note, or null for none." })
}).annotate({
  identifier: "RecordEdit",
  description: "Every value one record should have after an edit, and the revision it was made on"
})
/** The decoded value of `RecordEdit`: what a person sends to change one record. */
export type RecordEdit = typeof RecordEdit.Type

/**
 * Dollars as written ("$1,095.00", "8.6") to whole cents from the digits, never through a float. Empty text is no
 * price (`null`); text that is not an amount in whole cents, or more than 13 digits of dollars, is none.
 *
 * @example readCents("$1,095.00") // Option.some(109500)
 * @example readCents("1.005") // Option.none(): more than two decimals
 */
export const readCents = (text: string): Option.Option<number | null> => {
  const cleaned = Str.replace(/[$,\s]/g, "")(text)
  if (cleaned === "") return Option.some(null)
  const parts = /^(\d{1,13})(?:\.(\d{1,2}))?$/.exec(cleaned)
  if (parts === null) return Option.none()
  return Option.some(Number(parts[1] ?? "0") * 100 + Number(Str.slice(0, 2)(`${parts[2] ?? ""}00`)))
}

/**
 * A quantity written as plain digits ("120", "2.5"), or none. A comma is never read here: "1,250" may be twelve
 * hundred and fifty or one and a quarter, so the review proposes a reading for it and the person takes it.
 *
 * @example readQuantity("2.5") // Option.some(2.5)
 * @example readQuantity("1,250") // Option.none()
 */
export const readQuantity = (text: string): Option.Option<number> => {
  const trimmed = Str.trim(text)
  if (!/^\d{1,12}(?:\.\d{1,6})?$/.test(trimmed)) return Option.none()
  return Option.some(Number(trimmed))
}

const daysIn = (year: number, month: number): number =>
  month === 2
    ? year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
      ? 29
      : 28
    : Arr.contains([4, 6, 9, 11], month)
      ? 30
      : 31

/**
 * The ISO date for a year, month and day, or none when there is no such day.
 *
 * @example isoDate({ year: 2026, month: 3, day: 4 }) // Option.some("2026-03-04")
 * @example isoDate({ year: 2026, month: 2, day: 30 }) // Option.none()
 */
export const isoDate = (input: { readonly year: number; readonly month: number; readonly day: number }) => {
  const { year, month, day } = input
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > daysIn(year, month)) {
    return Option.none<string>()
  }
  return Option.some(`${year}-${Str.padStart(2, "0")(`${month}`)}-${Str.padStart(2, "0")(`${day}`)}`)
}

/**
 * A date written as an ISO date ("2026-03-04"), or none. Any other way of writing a date is read by the review, which
 * proposes the ISO date and, when the text has two readings (03/04/2026), asks which one.
 *
 * @example readDate("2026-03-04") // Option.some("2026-03-04")
 * @example readDate("03/04/2026") // Option.none()
 */
export const readDate = (text: string): Option.Option<string> => {
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(Str.trim(text))
  if (parts === null) return Option.none()
  return isoDate({ year: Number(parts[1]), month: Number(parts[2]), day: Number(parts[3]) })
}

/** The edit form as the person filled it in: the text of each box, and the choices as they are. */
export type RecordForm = {
  readonly name: string
  readonly quantity: string
  readonly unit: Unit
  readonly price: string
  readonly date: string
  readonly note: string
}

/** A field of the edit form that can hold a problem, and the sentence that says what to do about it. */
export type RecordFormProblems = Partial<Record<"name" | "quantity" | "price" | "date" | "note", string>>

/**
 * Reads the edit form into the values a record is stored with, or every problem in it at once, each a sentence that
 * says what to change. Money is read from the digits, as an import reads it; a note of only spaces is none.
 *
 * @example readRecordForm({ form: { ...form, price: "3.655" }, revision: 1 })
 * // { _tag: "Problems", problems: { price: "Price has more than two decimals. ..." } }
 */
export const readRecordForm = (input: {
  readonly form: RecordForm
  readonly revision: number
}):
  | { readonly _tag: "Edit"; readonly edit: RecordEdit }
  | { readonly _tag: "Problems"; readonly problems: RecordFormProblems } => {
  const { form } = input
  const name = Str.trim(form.name)
  const note = Str.trim(form.note)
  const quantity = readQuantity(form.quantity)
  const date = readDate(form.date)
  const found: ReadonlyArray<readonly [keyof RecordFormProblems, string | undefined]> = [
    [
      "name",
      name === ""
        ? "Name is empty. Every record needs a name."
        : name.length > 500
          ? "Name is longer than 500 characters. Shorten it."
          : undefined
    ],
    [
      "quantity",
      Option.isNone(quantity) || quantity.value > maxQuantity
        ? "Quantity is not a number. Write it as digits, for example 120 or 2.5."
        : undefined
    ],
    [
      "price",
      Option.isSome(readCents(form.price))
        ? undefined
        : /^\$?[\d,]+\.\d{3,}$/.test(Str.trim(form.price))
          ? "Price has more than two decimals. Round it to the cent, for example 12.50."
          : "Price is not an amount in dollars. Write it as digits, for example 12.50, or leave it empty."
    ],
    ["date", Option.isNone(date) ? "Date is not a date. Write it as year, month and day: 2026-03-04." : undefined],
    ["note", note.length > 32767 ? "Note is longer than 32,767 characters. Shorten it." : undefined]
  ]
  const problems = Arr.filterMap(found, ([field, message]) =>
    message === undefined ? Result.failVoid : Result.succeed([field, message] as const)
  )
  if (Arr.isReadonlyArrayNonEmpty(problems)) return { _tag: "Problems", problems: Rec.fromEntries(problems) }
  return {
    _tag: "Edit",
    edit: {
      revision: input.revision,
      name,
      quantity: Option.getOrElse(quantity, () => 0),
      unit: form.unit,
      priceCents: Option.getOrNull(readCents(form.price)),
      date: Option.getOrElse(date, () => ""),
      note: note === "" ? null : note
    }
  }
}

/**
 * The form of a code used to decide whether two rows are the same record: no spaces, upper case. "One record per
 * code" must hold for `brk-040 ` and `BRK-040`, so both the file check and the database's unique index compare this
 * key, never the text as typed.
 *
 * @example codeKey({ code: "brk-040 " }) // "BRK-040"
 */
export const codeKey = (input: { readonly code: string }): string =>
  Str.toUpperCase(Str.replace(/\s+/g, "")(input.code))
