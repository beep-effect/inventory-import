/**
 * One field of an item that a file column can fill, and the words the screens and the reasons use for each.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../internal/identity.ts"

/**
 * One field of an item that a file column can be matched to
 *
 * **Details**
 *
 * `decodeUnknownOption` gives `None` for any value that is not one of the listed fields.
 *
 * @see {@link Field.Encoded} for the input alternatives including `"sku"` and `"name"`
 * @category models
 */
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
  }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

/**
 * The fields of an item, in the order the screens list them.
 *
 * @category constants
 */
export const fields = Field.literals

export type Field = typeof Field.Type
export declare namespace Field {
  /**
   * The encoded form accepted by the `Field` schema.
   *
   * @see {@link Field} for the schema that distinguishes the cases including `"sku"` and `"name"`
   * @category models
   */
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

/**
 * One field's label, its word in a sentence, and whether an item must have it
 *
 * **Details**
 *
 * What the screens and the reasons know of one field: its label, its word in a sentence, and whether it is required.
 *
 * @see {@link FieldInfo.Encoded} for fields such as `label` and `word`
 * @category models
 */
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
) {
  static readonly is = S.is(this)
}
export declare namespace FieldInfo {
  /**
   * `FieldInfo` in memory: the same fields.
   *
   * @see {@link FieldInfo} for the schema that checks fields such as `label` and `word`
   * @category models
   */
  export interface Encoded {
    readonly label: string
    readonly word: string
    readonly required: boolean
  }
}

/**
 * Names shown for inventory fields in screens and row explanations.
 *
 * @category constants
 */
export const fieldLabels: R.ReadonlyRecord<Field, string> = {
  sku: "SKU",
  name: "Name",
  description: "Description",
  category: "Category",
  uom: "Unit of measure",
  unitCost: "Unit cost",
  quantityOnHand: "Quantity on hand",
  reorderPoint: "Reorder point",
  isActive: "Active",
  lotTracked: "Lot tracked",
  tags: "Tags",
  firstReceivedOn: "First received",
  discontinuedOn: "Discontinued on",
  dimensions: "Dimensions",
  vendors: "Vendors"
}

/**
 * Each field as a sentence names it after its first word. SKU keeps its capitals.
 *
 * @category constants
 */
export const fieldWords: R.ReadonlyRecord<Field, string> = {
  sku: "SKU",
  name: "name",
  description: "description",
  category: "category",
  uom: "unit of measure",
  unitCost: "unit cost",
  quantityOnHand: "quantity on hand",
  reorderPoint: "reorder point",
  isActive: "active",
  lotTracked: "lot tracked",
  tags: "tags",
  firstReceivedOn: "first received",
  discontinuedOn: "discontinued on",
  dimensions: "dimensions",
  vendors: "vendors"
}

/**
 * The registry of the fields: each field's label, its word in a sentence and whether it is required, written out so
 * no code changes a label's case. Every reason uses these, never the property name.
 *
 * @category getters
 */
export const fieldInfo: (field: Field) => FieldInfo = Field.match({
  sku: () => FieldInfo.make({ label: fieldLabels.sku, word: fieldWords.sku, required: true }),
  name: () => FieldInfo.make({ label: fieldLabels.name, word: fieldWords.name, required: true }),
  description: () => FieldInfo.make({ label: fieldLabels.description, word: fieldWords.description, required: false }),
  category: () => FieldInfo.make({ label: fieldLabels.category, word: fieldWords.category, required: true }),
  uom: () => FieldInfo.make({ label: fieldLabels.uom, word: fieldWords.uom, required: true }),
  unitCost: () => FieldInfo.make({ label: fieldLabels.unitCost, word: fieldWords.unitCost, required: true }),
  quantityOnHand: () =>
    FieldInfo.make({ label: fieldLabels.quantityOnHand, word: fieldWords.quantityOnHand, required: false }),
  reorderPoint: () =>
    FieldInfo.make({ label: fieldLabels.reorderPoint, word: fieldWords.reorderPoint, required: false }),
  isActive: () => FieldInfo.make({ label: fieldLabels.isActive, word: fieldWords.isActive, required: false }),
  lotTracked: () => FieldInfo.make({ label: fieldLabels.lotTracked, word: fieldWords.lotTracked, required: false }),
  tags: () => FieldInfo.make({ label: fieldLabels.tags, word: fieldWords.tags, required: false }),
  firstReceivedOn: () =>
    FieldInfo.make({ label: fieldLabels.firstReceivedOn, word: fieldWords.firstReceivedOn, required: false }),
  discontinuedOn: () =>
    FieldInfo.make({ label: fieldLabels.discontinuedOn, word: fieldWords.discontinuedOn, required: false }),
  dimensions: () => FieldInfo.make({ label: fieldLabels.dimensions, word: fieldWords.dimensions, required: false }),
  vendors: () => FieldInfo.make({ label: fieldLabels.vendors, word: fieldWords.vendors, required: false })
})

/**
 * Fields an item must have, in the order the screens list them. A file with no column for one of these cannot produce a ready row.
 *
 * @category constants
 */
export const requiredFields: ReadonlyArray<Field> = A.filter(fields, (field) => fieldInfo(field).required)
