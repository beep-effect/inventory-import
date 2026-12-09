/**
 * The catalog's cells: a category in its words, a set of dimensions as one line, a list of texts as a comma line, a
 * list of vendors as today's summary, and the day an item was added with who added it. Each draws exactly what the
 * Items table draws today.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { Vendor } from "@inventory/catalog-contract/Item/values/Vendor.value"
import type { Category } from "@inventory/catalog-contract/values/Category.value"
import { categoryWords } from "@inventory/catalog-contract/values/Category.value"
import type { DimensionsShown } from "@inventory/catalog-web/Items/ItemText.rules"
import { dimensionsText, vendorsText } from "@inventory/catalog-web/Items/ItemText.rules"
import { CellTitledText } from "@inventory/data-table/Cell.component"
import type { CellProps } from "@inventory/data-table/Kit.rules"
import type { CellReadingProps } from "@inventory/data-table/NamedCell.rules"
import { day, when } from "@inventory/ui/Dates.rules"

import { renderTime } from "./CatalogCells.atoms.ts"

type CatalogCellsCategoryProps = CellProps<Category>

/**
 * A category in the catalog's words ("raw-materials"), the words on hover too.
 *
 * @category components
 */
export const CatalogCellsCategory = (props: CatalogCellsCategoryProps) => (
  <CellTitledText text={categoryWords[props.value]} />
)

type CatalogCellsDimensionsProps = CellProps<DimensionsShown>

/**
 * A set of dimensions as one line: "78.8 × 56.9 × 2.6 cm", its digits lined up.
 *
 * @category components
 */
export const CatalogCellsDimensions = (props: CatalogCellsDimensionsProps) => (
  <span className="tabular-nums">{dimensionsText(props.value)}</span>
)

type CatalogCellsCommaListProps = CellProps<ReadonlyArray<string>>

/**
 * A list of texts as one comma line, cut at the column's edge, the whole line on hover. An empty list is drawn blank
 * before the cell is called.
 *
 * @category components
 */
export const CatalogCellsCommaList = (props: CatalogCellsCommaListProps) => (
  <span className="block truncate" title={A.join(props.value, ", ")}>
    {A.join(props.value, ", ")}
  </span>
)

type CatalogCellsVendorNamesProps = CellProps<ReadonlyArray<Vendor>>

/**
 * An item's vendors as today's Items summary ("2 · Summit Polymers preferred"), every vendor's name on hover.
 *
 * @category components
 */
export const CatalogCellsVendorNames = (props: CatalogCellsVendorNamesProps) => (
  <span
    className="block truncate"
    title={A.join(
      A.map(props.value, (vendor) => vendor.vendorName),
      ", "
    )}
  >
    {vendorsText(A.map(props.value, (vendor) => ({ name: vendor.vendorName, preferred: vendor.isPreferred })))}
  </span>
)

type CatalogCellsAddedByProps = CellReadingProps<DateTime.Utc, { readonly createdBy: string }>

/**
 * The day an item was added in words and who added it ("Dec 31, 2025 · Sample import"), the full time on hover: the
 * one cell that reads a field beside its value, `createdBy`, which it declares.
 *
 * @category components
 */
export const CatalogCellsAddedBy = (props: CatalogCellsAddedByProps) => {
  const label = AsyncResult.match(useAtomValue(renderTime), {
    onInitial: () => DateTime.formatIsoDateUtc(props.value),
    onFailure: () => DateTime.formatIsoDateUtc(props.value),
    onSuccess: ({ value }) => day(props.value, value)
  })
  return (
    <span title={`${when(props.value)} · ${props.fields.createdBy}`}>
      {label} · {props.fields.createdBy}
    </span>
  )
}
