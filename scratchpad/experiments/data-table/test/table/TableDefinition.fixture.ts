/**
 * A written Items definition shared by the schema and compatibility tests.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { TableKeep } from "../../table/TableAddress.ts"
import { CellName, ColumnDrawing } from "../../table/TableDefinition.ts"

/** A constructor for an input format drawing with its rule as written on the wire. */
export const EncodedFormatDrawing = ColumnDrawing.cases.Format.mapFields(({ rule, ...fields }) => ({
  ...fields,
  rule: S.toEncoded(rule)
}))

/** The Items definition with the range controls in toolbar order. */
export const itemsDefinitionJson = {
  objectType: "@inventory/catalog-contract/StoredItem",
  keep: TableKeep.cases.Address.make({ prefix: "" }),
  derived: [
    { property: "isActive", derivation: "ItemIsActive" },
    { property: "discontinuedOn", derivation: "ItemDiscontinuedOn" }
  ],
  columns: [
    { property: "name", access: "Edits", label: "Name", opening: { width: 200 } },
    {
      property: "sku",
      access: "Reads",
      label: "SKU",
      drawing: ColumnDrawing.cases.Cell.make({ name: CellName.make("Code") }),
      opening: { width: 104 }
    },
    { property: "category", access: "Edits", label: "Category", opening: { width: 136, listed: true } },
    { property: "uom", access: "Edits", label: "UoM", opening: { width: 84, filterKind: "Select", listed: true } },
    {
      property: "unitCost",
      access: "Edits",
      label: "Unit cost",
      parameters: { currency: { type: "Constant", value: "USD" } },
      opening: { width: 104 }
    },
    {
      property: "quantityOnHand",
      access: "Edits",
      label: "Qty on hand",
      drawing: EncodedFormatDrawing.make({
        rule: {
          type: "Number",
          format: {
            type: "CustomUnit",
            baseFormatOptions: { maximumFractionDigits: 20 },
            unit: { type: "PropertyType", propertyApiName: "uom" }
          }
        }
      }),
      parameters: { unit: { type: "PropertyType", propertyApiName: "uom" } },
      opening: { width: 136 }
    },
    {
      property: "reorderPoint",
      access: "Edits",
      label: "Reorder point",
      drawing: EncodedFormatDrawing.make({
        rule: {
          type: "Number",
          format: {
            type: "CustomUnit",
            baseFormatOptions: { maximumFractionDigits: 20 },
            unit: { type: "PropertyType", propertyApiName: "uom" }
          }
        }
      }),
      parameters: { unit: { type: "PropertyType", propertyApiName: "uom" } },
      opening: { width: 116, stepsAside: 7 }
    },
    {
      property: "isActive",
      access: "Reads",
      label: "Active",
      parameters: { flagWords: { valueIfTrue: "Active", valueIfFalse: "Inactive" } },
      opening: { width: 98, stepsAside: 8, plainHeading: true, filterKind: "Select", listed: true }
    },
    {
      property: "lotTracked",
      access: "Edits",
      label: "Lot tracked",
      parameters: { flagWords: { valueIfTrue: "Lot tracked", valueIfFalse: "Not tracked" } },
      opening: { width: 122, stepsAside: 5, plainHeading: true, filterKind: "Select", listed: true }
    },
    {
      property: "tags",
      access: "Reads",
      label: "Tags",
      drawing: ColumnDrawing.cases.Cell.make({ name: CellName.make("CommaList") }),
      opening: { width: 150, stepsAside: 3, plainHeading: true, listed: true }
    },
    { property: "firstReceivedOn", access: "Edits", label: "First received", opening: { width: 124, stepsAside: 6 } },
    {
      property: "discontinuedOn",
      access: "Reads",
      label: "Discontinued",
      opening: { width: 124, stepsAside: 4, plainHeading: true }
    },
    {
      property: "dimensions",
      access: "Reads",
      label: "Dimensions",
      opening: { width: 176, stepsAside: 2, plainHeading: true }
    },
    {
      property: "vendors",
      access: "Reads",
      label: "Vendors",
      drawing: ColumnDrawing.cases.Cell.make({ name: CellName.make("VendorNames") }),
      opening: { width: 232, stepsAside: 9, plainHeading: true }
    },
    {
      property: "createdAt",
      access: "Reads",
      label: "Added",
      drawing: ColumnDrawing.cases.Cell.make({ name: CellName.make("AddedBy") }),
      opening: { width: 180, stepsAside: 1 }
    }
  ],
  opening: {
    order: [{ property: "sku", direction: "Asc" }],
    quickFacets: ["category", "uom"],
    rangeFilters: ["quantityOnHand", "unitCost", "firstReceivedOn"],
    alwaysShown: ["name"]
  }
}
