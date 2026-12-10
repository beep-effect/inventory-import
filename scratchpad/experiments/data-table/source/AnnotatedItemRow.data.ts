/**
 * The scratch Items view's annotated row. The catalog owns StoredItem. This view declares the two fields it
 * already computed from stocking at its boundary.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { CalendarDay } from "@beep/schema/LocalDate"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { PropertyOrdering } from "@beep/table-schema/Ordering"
import { ColumnAnnotation, annotateOptionalColumn, tableAnnotationFor } from "@beep/table-schema/TableAnnotations"
import { CellName, ColumnDrawing, ColumnOpening, TableOpening } from "@beep/table-schema/TableDefinition"

import { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import type { ColumnId } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { labels } from "@inventory/catalog-web/Items/ItemColumnLayout.data"

import { $I } from "../internal/identity.ts"
import {
  inDollars,
  inItsUnit,
  inUom,
  itemsColumnOrder,
  itemsFlagParameters,
  itemsOpening,
  laidOut
} from "./ItemTableSettings.data.ts"

interface ItemColumnOptions {
  readonly opening?: NonNullable<Parameters<typeof ColumnOpening.make>[0]>
  readonly annotation?: Omit<NonNullable<Parameters<typeof ColumnAnnotation.make>[0]>, "opening">
}

type ItemColumnAnnotation = {
  readonly title: string
  readonly dataTableColumn: ColumnAnnotation
}

const itemColumn: {
  (options: ItemColumnOptions): (column: ColumnId) => ItemColumnAnnotation
  (column: ColumnId, options: ItemColumnOptions): ItemColumnAnnotation
} = dual(2, (column: ColumnId, options: ItemColumnOptions): ItemColumnAnnotation => ({
  title: labels[column],
  dataTableColumn: ColumnAnnotation.make({
    ...options.annotation,
    opening: ColumnOpening.make({ ...laidOut(column), ...options.opening })
  })
}))

const cell = (name: string): ColumnDrawing => ColumnDrawing.cases.Cell.make({ name: CellName.make(name) })
const quantity = {
  drawing: ColumnDrawing.cases.Format.make({ rule: inUom }),
  parameters: inItsUnit
}
const activeFlag = { plainHeading: true, filterKind: O.some("Select" as const), listed: true }
const fields = {
  ...StoredItem.fields,
  name: StoredItem.fields.name.annotateKey(itemColumn("name", {})),
  sku: StoredItem.fields.sku.annotateKey(itemColumn("sku", { annotation: { drawing: cell("Code") } })),
  category: StoredItem.fields.category.annotateKey(itemColumn("category", { opening: { listed: true } })),
  uom: StoredItem.fields.uom.annotateKey(
    itemColumn("uom", { opening: { filterKind: O.some("Select"), listed: true } })
  ),
  unitCost: StoredItem.fields.unitCost.annotateKey(itemColumn("unitCost", { annotation: { parameters: inDollars } })),
  quantityOnHand: StoredItem.fields.quantityOnHand.annotateKey(itemColumn("quantityOnHand", { annotation: quantity })),
  reorderPoint: StoredItem.fields.reorderPoint.annotateKey(itemColumn("reorderPoint", { annotation: quantity })),
  isActive: S.Boolean.annotateKey(
    itemColumn("isActive", { opening: activeFlag, annotation: { parameters: itemsFlagParameters.isActive } })
  ),
  lotTracked: StoredItem.fields.lotTracked.annotateKey(
    itemColumn("lotTracked", {
      opening: activeFlag,
      annotation: { parameters: itemsFlagParameters.lotTracked }
    })
  ),
  tags: StoredItem.fields.tags.annotateKey(
    itemColumn("tags", { opening: { plainHeading: true, listed: true }, annotation: { drawing: cell("CommaList") } })
  ),
  firstReceivedOn: StoredItem.fields.firstReceivedOn.annotateKey(itemColumn("firstReceivedOn", {})),
  discontinuedOn: CalendarDay.pipe(
    annotateOptionalColumn(itemColumn("discontinuedOn", { opening: { plainHeading: true } }))
  ),
  dimensions: StoredItem.fields.dimensions.annotateKey(itemColumn("dimensions", { opening: { plainHeading: true } })),
  vendors: StoredItem.fields.vendors.annotateKey(
    itemColumn("vendors", { opening: { plainHeading: true }, annotation: { drawing: cell("VendorNames") } })
  ),
  createdAt: StoredItem.fields.createdAt.annotateKey(
    itemColumn("createdAt", { annotation: { drawing: cell("AddedBy") } })
  )
}

/**
 * The annotated Items view, with Active and Discontinued already present in a decoded row.
 *
 * @category models
 */
export class AnnotatedItemRow extends S.Opaque<AnnotatedItemRow, { readonly brand: unique symbol }>()(
  S.Struct(fields).pipe(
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
    readonly discontinuedOn?: CalendarDay.Encoded
  }
}
