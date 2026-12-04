/**
 * One field of an item that a file column can fill, and the words the screens and the reasons use for each.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../internal/identity.ts"

/** One field of an item that a file column can be matched to. */
// literal-case: item field and D1 column names
export const Field = LiteralKit([
  "sku",
  "name",
  "description",
  "category",
  "uom",
  "unitCost",
  "quantityOnHand",
  "reorderPoint",
  "isActive",
  "lotTracked",
  "tags",
  "firstReceivedOn",
  "discontinuedOn",
  "dimensions",
  "vendors"
]).pipe(
  $I.annotate("Field", {
    description: "One field of an item that a file column can be matched to"
  })
)

/** The fields of an item, in the order the screens list them. */
export const fields = Field.literals

/** The decoded value of `Field`: one field of an item that a file column can be matched to. */
export type Field = typeof Field.Type
/** The encoded value of `Field`, written out. */
export declare namespace Field {
  export type Encoded =
    | "sku"
    | "name"
    | "description"
    | "category"
    | "uom"
    | "unitCost"
    | "quantityOnHand"
    | "reorderPoint"
    | "isActive"
    | "lotTracked"
    | "tags"
    | "firstReceivedOn"
    | "discontinuedOn"
    | "dimensions"
    | "vendors"
}

/** What the screens and the reasons know of one field: its label, its word in a sentence, and whether it is required. */
export class FieldInfo extends S.Opaque<FieldInfo, { readonly brand: unique symbol }>()(
  S.Struct({
    label: S.NonEmptyString.pipe(S.annotateKey({ description: "The words the screens use for the field" })),
    word: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The field as a sentence names it after its first word; SKU keeps its capitals" })
    ),
    required: S.Boolean.pipe(
      S.annotateKey({ description: "Whether an item must have it: a file with no column for it has no ready row" })
    )
  }).pipe(
    $I.annotate("FieldInfo", {
      description: "One field's label, its word in a sentence, and whether an item must have it"
    })
  )
) {}
/** `FieldInfo` in memory: the same fields. */
export declare namespace FieldInfo {
  export interface Encoded {
    readonly label: string
    readonly word: string
    readonly required: boolean
  }
}

/**
 * The registry of the fields: each field's label, its word in a sentence and whether it is required, written out so
 * no code changes a label's case. Every reason uses these, never the property name.
 */
export const fieldInfo: (field: Field) => FieldInfo = Field.match({
  sku: () => FieldInfo.make({ label: "SKU", word: "SKU", required: true }),
  name: () => FieldInfo.make({ label: "Name", word: "name", required: true }),
  description: () => FieldInfo.make({ label: "Description", word: "description", required: false }),
  category: () => FieldInfo.make({ label: "Category", word: "category", required: true }),
  uom: () => FieldInfo.make({ label: "Unit of measure", word: "unit of measure", required: true }),
  unitCost: () => FieldInfo.make({ label: "Unit cost", word: "unit cost", required: true }),
  quantityOnHand: () => FieldInfo.make({ label: "Quantity on hand", word: "quantity on hand", required: false }),
  reorderPoint: () => FieldInfo.make({ label: "Reorder point", word: "reorder point", required: false }),
  isActive: () => FieldInfo.make({ label: "Active", word: "active", required: false }),
  lotTracked: () => FieldInfo.make({ label: "Lot tracked", word: "lot tracked", required: false }),
  tags: () => FieldInfo.make({ label: "Tags", word: "tags", required: false }),
  firstReceivedOn: () => FieldInfo.make({ label: "First received", word: "first received", required: false }),
  discontinuedOn: () => FieldInfo.make({ label: "Discontinued on", word: "discontinued on", required: false }),
  dimensions: () => FieldInfo.make({ label: "Dimensions", word: "dimensions", required: false }),
  vendors: () => FieldInfo.make({ label: "Vendors", word: "vendors", required: false })
})

/** The words the screens use for each field (`fieldInfo`'s label). Every reason uses these, never the property name. */
export const fieldLabels: Readonly<Record<Field, string>> = R.map(Field.Enum, (field) => fieldInfo(field).label)

/**
 * Each field as a sentence names it after its first word ("Type the unit of measure", "quantity on hand is a whole
 * number"): `fieldInfo`'s word, the label in lower case. SKU keeps its capitals.
 */
export const fieldWords: Readonly<Record<Field, string>> = R.map(Field.Enum, (field) => fieldInfo(field).word)

/** Fields an item must have, in the order the screens list them. A file with no column for one of these cannot produce a ready row. */
export const requiredFields: ReadonlyArray<Field> = A.filter(fields, (field) => fieldInfo(field).required)
