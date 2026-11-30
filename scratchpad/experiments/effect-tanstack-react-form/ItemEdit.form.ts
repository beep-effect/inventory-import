/**
 * The item editor's form, declared from schemas: a codec for each field (the import's own readers, and
 * `readItemForm`'s sentences), the rule over two fields, and the edit they become. `ItemEdit.test.ts` holds it equal
 * to `readItemForm`, the rule written by hand that it is to replace.
 *
 * @packageDocumentation
 */
import { ItemEdit, maxDescriptionLength } from "@inventory/catalog-contract/Item/Item.read"
import { maxNameLength } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { Uom } from "@inventory/catalog-contract/Item/values/Uom.value"
import { Category } from "@inventory/catalog-contract/values/Category.value"
import { readCount, readDate, readDecimal } from "@inventory/catalog-domain/Review/CellReading.rules"
import { cellValue, isBlank } from "@inventory/catalog-domain/Review/CellRules.rules"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import { across, fieldCodec } from "./Form.ts"

const count = new Intl.NumberFormat("en-US")

/** A reader's value, or the sentence said when it finds none. */
const orSay = <A>(found: O.Option<A>, sentence: string): Result.Result<A, string> =>
  O.match(found, { onNone: () => Result.fail(sentence), onSome: (value) => Result.succeed(value) })

/** A field that may be left empty: null when it is, read when something is typed. */
const emptyOr =
  <A>(read: (text: string) => O.Option<A>, sentence: string) =>
  (text: string): Result.Result<A | null, string> =>
    isBlank(text) ? Result.succeed(null) : orSay(read(text), sentence)

const showOrBlank = <A>(value: A | null): string => (value === null ? "" : `${value}`)

/** The name as typed, its spaces off, 1 to 120 characters. */
export const NameField = fieldCodec(S.String)({
  read: (text) => {
    const name = cellValue(text)
    return Str.isEmpty(name)
      ? Result.fail("Name is empty. Every item needs a name.")
      : name.length > maxNameLength
        ? Result.fail(`Name is longer than ${maxNameLength} characters. Shorten it.`)
        : Result.succeed(name)
  },
  show: (name) => name
})

/** The description as typed, its spaces off; null when the box is empty. */
export const DescriptionField = fieldCodec(S.NullOr(S.String))({
  read: (text) => {
    const description = cellValue(text)
    return description.length > maxDescriptionLength
      ? Result.fail(
          `Description is ${count.format(description.length)} characters long. It can hold ${count.format(maxDescriptionLength)}: shorten it.`
        )
      : Result.succeed(Str.isEmpty(description) ? null : description)
  },
  show: showOrBlank
})

/** A cost typed as digits, read as the import reads a cell. */
export const CostField = fieldCodec(S.String)({
  read: (text) =>
    orSay(
      readDecimal(text),
      "Unit cost is not an amount in dollars with up to 4 decimals. Write it as digits, for example 12.50."
    ),
  show: (digits) => digits
})

/** The quantity on hand: an empty box is refused, never read as 0 (Benjamin, 2026-11-26). */
export const QuantityField = fieldCodec(S.Finite)({
  read: (text) =>
    isBlank(text)
      ? Result.fail("Quantity on hand is empty. Write it as digits, for example 120, or 0 when there is none.")
      : orSay(readCount(text), "Quantity on hand is not a whole number. Write it as digits, for example 120."),
  show: (quantity) => `${quantity}`
})

export const ReorderPointField = fieldCodec(S.NullOr(S.Finite))({
  read: emptyOr(readCount, "Reorder point is not a whole number. Write it as digits, or leave it empty."),
  show: showOrBlank
})

export const FirstReceivedField = fieldCodec(S.NullOr(S.String))({
  read: emptyOr(readDate, "First received is not a date. Write it as year, month and day: 2026-03-04."),
  show: showOrBlank
})

export const DiscontinuedField = fieldCodec(S.NullOr(S.String))({
  read: emptyOr(readDate, "Discontinued on is not a date. Write it as year, month and day: 2026-03-04."),
  show: showOrBlank
})

/** What each field of the item editor reads into, before the two about stocking become one value. */
const ItemFields = S.Struct({
  revision: S.Int.annotateKey({ description: "The revision of the item the form was opened on" }),
  name: NameField.annotateKey({ description: "The name" }),
  category: Category.annotateKey({ description: "The category selected" }),
  uom: Uom.annotateKey({ description: "The unit selected" }),
  unitCost: CostField.annotateKey({ description: "The unit cost, as digits" }),
  quantityOnHand: QuantityField.annotateKey({ description: "The quantity on hand" }),
  isActive: S.Boolean.pipe(
    S.annotateKey({ description: "The active choice" }),
    S.withConstructorDefault(Effect.succeed(true))
  ),
  lotTracked: S.Boolean.pipe(
    S.annotateKey({ description: "The lot tracking choice" }),
    S.withConstructorDefault(Effect.succeed(false))
  ),
  description: DescriptionField.annotateKey({ description: "The description; null for none" }),
  reorderPoint: ReorderPointField.annotateKey({ description: "The reorder point; null for none" }),
  firstReceivedOn: FirstReceivedField.annotateKey({ description: "The received date; null for none" }),
  discontinuedOn: DiscontinuedField.annotateKey({ description: "The discontinued date; null for none" })
})

type Read = typeof ItemFields.Type

/**
 * The item editor's fields read into the edit that is sent. Its encoded side is what the form holds: the text of
 * each box and the choices as they are. The edit's own schema then checks what was read, as the server will.
 */
export const ItemEditForm = ItemFields.pipe(
  S.decodeTo(
    ItemEdit,
    SchemaTransformation.transform({
      decode: ({ isActive, discontinuedOn, ...read }: Read): ItemEdit.Encoded => ({
        ...read,
        stocking:
          discontinuedOn === null ? { kind: isActive ? "active" : "inactive" } : { kind: "discontinued", on: discontinuedOn }
      }),
      encode: ({ stocking, ...edit }: ItemEdit.Encoded): Read => ({
        ...edit,
        isActive: stocking.kind === "active",
        discontinuedOn: stocking.kind === "discontinued" ? stocking.on : null
      })
    })
  )
)

/** What the item editor holds as typed. */
export type ItemValues = typeof ItemEditForm.Encoded

/** The rule over two fields: read from what was typed, so it is said with the fields' own problems. */
export const itemAcross = [
  across<ItemValues>()("isActive", ({ isActive, discontinuedOn }) =>
    isActive && !isBlank(discontinuedOn)
      ? O.some("A discontinued item cannot be active. Switch Active off, or clear the discontinued date.")
      : O.none()
  )
]
