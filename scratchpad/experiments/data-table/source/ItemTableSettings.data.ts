/**
 * Authored Items settings shared by the live builder and the scratch row's default table.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as O from "effect/Option"

import { FlagWords, FormatParameters } from "@beep/table-schema/FormatChoice"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { TableKeep } from "@beep/table-schema/TableAddress"
import { NumberFormat, PropertyOrConstant, ValueFormat } from "@beep/table-schema/ValueFormat"

import type { ColumnId } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { quickFilters, widths } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { everyDigitOptions } from "@inventory/data-table/FormatChoice.rules"

const uomText = PropertyOrConstant.cases.PropertyType.make({ propertyApiName: PropertyApiName.make("uom") })

export const inUom: ValueFormat = ValueFormat.cases.Number.make({
  format: NumberFormat.cases.CustomUnit.make({ unit: uomText, baseFormatOptions: everyDigitOptions })
})

// What the items' parametric formats may use: a quantity's unit is its row's UoM; a unit cost is in US dollars, as
// today's money cell writes it.
export const inItsUnit = FormatParameters.make({ unit: O.some(uomText) })
export const inDollars = FormatParameters.make({
  currency: O.some(PropertyOrConstant.cases.Constant.make({ value: "USD" }))
})
// Each yes-or-no column can add its own pair of words. The default is Yes and No.
const flagLabels: {
  (valueIfFalse: string): (valueIfTrue: string) => FormatParameters
  (valueIfTrue: string, valueIfFalse: string): FormatParameters
} = dual(2, (valueIfTrue: string, valueIfFalse: string) =>
  FormatParameters.make({ flagWords: O.some(FlagWords.make({ valueIfTrue, valueIfFalse })) })
)

/** The additional words on the two Items flag columns. */
export const itemsFlagParameters = {
  isActive: flagLabels("Active", "Inactive"),
  lotTracked: flagLabels("Lot tracked", "Not tracked")
}

/**
 * The room a heading's arrow takes from its label: the icon (16 px) and the gap before it (6 px).
 *
 * @category data
 */
export const headingArrowWidth = 16 + 6

export const laidOut = (id: ColumnId) => ({
  width: O.some(widths[id][0] + (id === "isActive" || id === "lotTracked" ? headingArrowWidth : 0)),
  stepsAside: widths[id][1]
})

/** The visible Items columns in display order. */
export const itemsColumnOrder = [
  "name",
  "sku",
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
  "vendors",
  "createdAt"
] as const satisfies ReadonlyArray<ColumnId>

/** The Items table keeps its state at the root address. */
export const itemsTableKeep = TableKeep.cases.Address.make({ prefix: "" })

/** The opening sort, toolbar order and always-shown column. */
export const itemsOpening = {
  order: [{ property: "sku", direction: "Asc" }],
  quickFacets: quickFilters,
  rangeFilters: ["quantityOnHand", "unitCost", "firstReceivedOn"],
  alwaysShown: ["name"]
} as const
