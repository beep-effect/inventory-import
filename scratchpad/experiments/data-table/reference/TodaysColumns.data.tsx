/**
 * Today's fifteen Items columns as the "Today's" reference tab gives them to `ListTable`: their headings, widths, sort
 * values, cells' words and blank rules, as the Items page writes them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"

import * as English from "@beep/locale/English"

import { discontinuedOn, isActive } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { labels, widths } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { costOf, dimensionsText, vendorsText } from "@inventory/catalog-web/Items/ItemText.rules"
import { formatWhole } from "@inventory/data-table/CellFormat.rules"
import { Code } from "@inventory/ui/Code.component"
import type { ListColumn } from "@inventory/ui/ListTable.component"
import { NotSet } from "@inventory/ui/NotSet.component"

import { TodaysAddedCell } from "./TodaysAddedCell.component.tsx"

const column: {
  (rest: Omit<ListColumn<StoredItem>, "id" | "label" | "width">): (id: keyof typeof widths) => ListColumn<StoredItem>
  (id: keyof typeof widths, rest: Omit<ListColumn<StoredItem>, "id" | "label" | "width">): ListColumn<StoredItem>
} = dual(
  2,
  (id: keyof typeof widths, rest: Omit<ListColumn<StoredItem>, "id" | "label" | "width">): ListColumn<StoredItem> => ({
    id,
    label: labels[id],
    width: O.some(widths[id][0]),
    ...rest
  })
)

const none = { cell: O.none(), title: O.none() }
const yesNo = (value: boolean) => (value ? "Yes" : "No")

const unavailablePointSort = -1

// Each column's `blank` is the Items page's (`ItemsPage.screen.tsx`, its cards' `blank`): a phone card leaves off the
// line of a value the item does not have, never "Not set".
/**
 * Today's fifteen Items columns as the reference tab gives them to `ListTable`: each one's sort value, cell and blank
 * rule, as the Items page writes them.
 *
 * @category data
 */
export const todaysColumns: ReadonlyArray<ListColumn<StoredItem>> = [
  column("name", { ...none, value: O.some((row) => row.name) }),
  column("sku", { value: O.some((row) => row.sku), cell: O.some((row) => <Code>{row.sku}</Code>), title: O.none() }),
  column("category", { ...none, value: O.some((row) => categoryWords[row.category]), facet: true }),
  column("uom", { ...none, value: O.some((row) => row.uom), facet: true }),
  column("unitCost", {
    align: "right",
    value: O.some((row) => BigDecimal.toNumberUnsafe(row.unitCost)),
    cell: O.some((row) => costOf(row.unitCost)),
    title: O.none()
  }),
  column("quantityOnHand", {
    align: "right",
    value: O.some((row) => row.quantityOnHand),
    cell: O.some((row) => `${formatWhole(row.quantityOnHand, English.formatters)} ${row.uom}`),
    title: O.none()
  }),
  column("reorderPoint", {
    align: "right",
    value: O.some((row) =>
      O.match(row.reorderPoint, {
        onNone: () => unavailablePointSort,
        onSome: (point) => Number(point)
      })
    ),
    blank: (row) => O.isNone(row.reorderPoint),
    cell: O.some((row) =>
      O.match(row.reorderPoint, {
        onNone: () => <NotSet />,
        onSome: (point) => `${formatWhole(point, English.formatters)} ${row.uom}`
      })
    ),
    title: O.none()
  }),
  column("isActive", { ...none, value: O.some((row) => yesNo(isActive(row.stocking))), sortable: false }),
  column("lotTracked", { ...none, value: O.some((row) => yesNo(row.lotTracked)), sortable: false }),
  column("tags", {
    value: O.some((row) => A.join(row.tags, ", ")),
    blank: (row) => A.isReadonlyArrayEmpty(row.tags),
    cell: O.some((row) => (A.isReadonlyArrayEmpty(row.tags) ? <NotSet /> : A.join(row.tags, ", "))),
    title: O.none(),
    sortable: false
  }),
  // As today's Items cell: the held instant (midnight UTC) written as its UTC day.
  column("firstReceivedOn", {
    value: O.some((row) => O.match(row.firstReceivedOn, { onNone: () => "", onSome: DateTime.formatIsoDateUtc })),
    blank: (row) => O.isNone(row.firstReceivedOn),
    cell: O.some((row) =>
      O.match(row.firstReceivedOn, {
        onNone: () => <NotSet />,
        onSome: (day) => <span className="tabular-nums">{DateTime.formatIsoDateUtc(day)}</span>
      })
    ),
    title: O.none()
  }),
  column("discontinuedOn", {
    value: O.some((row) =>
      O.match(discontinuedOn(row.stocking), { onNone: () => "", onSome: DateTime.formatIsoDateUtc })
    ),
    blank: (row) => O.isNone(discontinuedOn(row.stocking)),
    cell: O.some((row) =>
      O.match(discontinuedOn(row.stocking), {
        onNone: () => <NotSet />,
        onSome: (day) => <span className="tabular-nums">{DateTime.formatIsoDateUtc(day)}</span>
      })
    ),
    title: O.none(),
    sortable: false
  }),
  column("dimensions", {
    value: O.some((row) => O.match(row.dimensions, { onNone: () => "", onSome: dimensionsText })),
    blank: (row) => O.isNone(row.dimensions),
    cell: O.some((row) =>
      O.match(row.dimensions, {
        onNone: () => <NotSet />,
        onSome: (size) => <span className="tabular-nums">{dimensionsText(size)}</span>
      })
    ),
    title: O.none(),
    sortable: false
  }),
  column("vendors", {
    value: O.some((row) => row.vendors.length),
    blank: (row) => A.isReadonlyArrayEmpty(row.vendors),
    cell: O.some((row) =>
      A.isReadonlyArrayEmpty(row.vendors) ? (
        <NotSet />
      ) : (
        vendorsText(A.map(row.vendors, (vendor) => ({ name: vendor.vendorName, preferred: vendor.isPreferred })))
      )
    ),
    title: O.none(),
    sortable: false
  }),
  column("createdAt", {
    // Sorted by the time, as the Items page sorts it; the words are the cell's and its title's.
    value: O.some((row) => DateTime.toEpochMillis(row.createdAt)),
    // As today's Items: the day in words and who, the full time on hover.
    cell: O.some((row) => <TodaysAddedCell row={row} />),
    title: O.none(),
    searchable: false
  })
]
