/**
 * One field of an item that a file column can fill, and the words the screens and the reasons use for each.
 *
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

/** One field of an item that a file column can be matched to. */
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
]).annotate({
  description: "One field of an item that a file column can be matched to"
})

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

/** The words the screens use for each field. Every reason uses these, never the property name. */
export const fieldLabels: Readonly<Record<Field, string>> = {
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
 * Each field as a sentence names it after its first word ("Type the unit of measure", "quantity on hand is a whole
 * number"): `fieldLabels` in lower case, written out so no code changes a label's case. SKU keeps its capitals.
 */
export const fieldWords: Readonly<Record<Field, string>> = {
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

/** Fields an item must have. A file with no column for one of these cannot produce a ready row. */
export const requiredFields: ReadonlyArray<Field> = ["sku", "name", "category", "uom", "unitCost"]
