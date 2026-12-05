/**
 * The scratch Items view's annotated row. The catalog owns StoredItem. This view declares the two fields it
 * already computed from stocking at its boundary.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ColumnId } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { labels } from "@inventory/catalog-web/Items/ItemColumnLayout.data"

import { PropertyApiName } from "../core/Identifier/Identifier.model.ts"
import { PropertyOrdering } from "../core/Ordering/Ordering.model.ts"
import { Day } from "../core/Value/Value.model.ts"
import { $I } from "../internal/identity.ts"
import { ColumnAnnotation, annotateOptionalColumn, tableAnnotationFor } from "../table/TableAnnotations.ts"
import { CellName, ColumnDrawing, ColumnOpening, TableOpening } from "../table/TableDefinition.ts"
import {
  inDollars,
  inItsUnit,
  inUom,
  itemsColumnOrder,
  itemsFlagParameters,
  itemsOpening,
  laidOut
} from "./ItemTableSettings.data.ts"

const itemColumn = (
  column: ColumnId,
  opening: NonNullable<Parameters<typeof ColumnOpening.make>[0]> = {},
  settings: Omit<NonNullable<Parameters<typeof ColumnAnnotation.make>[0]>, "opening"> = {}
) => ({
  title: labels[column],
  dataTableColumn: ColumnAnnotation.make({
    ...settings,
    opening: ColumnOpening.make({ ...laidOut(column), ...opening })
  })
})

const cell = (name: string): ColumnDrawing => ColumnDrawing.cases.Cell.make({ name: CellName.make(name) })
const quantity = {
  drawing: ColumnDrawing.cases.Format.make({ rule: inUom }),
  parameters: inItsUnit
}
const activeFlag = { plainHeading: true, filterKind: O.some("Select" as const), listed: true }
const fields = S.Struct({
  ...StoredItem.fields,
  name: StoredItem.fields.name.annotateKey(itemColumn("name")),
  sku: StoredItem.fields.sku.annotateKey(itemColumn("sku", {}, { drawing: cell("Code") })),
  category: StoredItem.fields.category.annotateKey(itemColumn("category", { listed: true })),
  uom: StoredItem.fields.uom.annotateKey(itemColumn("uom", { filterKind: O.some("Select"), listed: true })),
  unitCost: StoredItem.fields.unitCost.annotateKey(itemColumn("unitCost", {}, { parameters: inDollars })),
  quantityOnHand: StoredItem.fields.quantityOnHand.annotateKey(itemColumn("quantityOnHand", {}, quantity)),
  reorderPoint: StoredItem.fields.reorderPoint.annotateKey(itemColumn("reorderPoint", {}, quantity)),
  isActive: S.Boolean.annotateKey(itemColumn("isActive", activeFlag, { parameters: itemsFlagParameters.isActive })),
  lotTracked: StoredItem.fields.lotTracked.annotateKey(
    itemColumn("lotTracked", activeFlag, {
      parameters: itemsFlagParameters.lotTracked
    })
  ),
  tags: StoredItem.fields.tags.annotateKey(
    itemColumn("tags", { plainHeading: true, listed: true }, { drawing: cell("CommaList") })
  ),
  firstReceivedOn: StoredItem.fields.firstReceivedOn.annotateKey(itemColumn("firstReceivedOn")),
  discontinuedOn: Day.pipe(annotateOptionalColumn(itemColumn("discontinuedOn", { plainHeading: true }))),
  dimensions: StoredItem.fields.dimensions.annotateKey(itemColumn("dimensions", { plainHeading: true })),
  vendors: StoredItem.fields.vendors.annotateKey(
    itemColumn("vendors", { plainHeading: true }, { drawing: cell("VendorNames") })
  ),
  createdAt: StoredItem.fields.createdAt.annotateKey(itemColumn("createdAt", {}, { drawing: cell("AddedBy") }))
})

/**
 * The annotated Items view, with Active and Discontinued already present in a decoded row.
 *
 * @category models
 */
export class AnnotatedItemRow extends S.Opaque<AnnotatedItemRow, { readonly brand: unique symbol }>()(
  fields.pipe(
    $I.annotate("AnnotatedItemRow", {
      description: "A stored item with the scratch view's Active and Discontinued fields.",
      dataTable: tableAnnotationFor(fields)({
        columns: itemsColumnOrder,
        opening: TableOpening.make({
          order: A.map(itemsOpening.order, ({ property, direction }) =>
            PropertyOrdering.make({ property: PropertyApiName.make(property), direction: O.some(direction) })
          ),
          quickFacets: A.map(itemsOpening.quickFacets, (name) => PropertyApiName.make(name)),
          rangeFilters: A.map(itemsOpening.rangeFilters, (name) => PropertyApiName.make(name)),
          alwaysShown: A.map(itemsOpening.alwaysShown, (name) => PropertyApiName.make(name))
        })
      })
    })
  )
) {}

/** Encoded forms of {@link AnnotatedItemRow}. */
export declare namespace AnnotatedItemRow {
  /** A stored item with the augmented view fields. */
  export interface Encoded extends StoredItem.Encoded {
    readonly isActive: boolean
    readonly discontinuedOn?: Day.Encoded
  }
}
