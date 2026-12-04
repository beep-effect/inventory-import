/**
 * The "Today's" reference tab: the design system's own `ListTable` over the same rows and today's Items columns (their
 * headings, widths, cells' words and the Category and UoM quick filters), so each region of the derived table can be
 * compared with today's. It is a held list, not the Items page: its first column is pinned (Items pins none), it pages
 * (the page footer is the one removal), it opens in the file's order (Items opens on SKU ascending), it has no edit
 * column, its counts are over all rows, and its empty row is the held list's. The tab says so above the table.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { discontinuedOn, isActive } from "@inventory/catalog-contract/Item/values/Stocking.value"
import { categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { labels, widths } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { costOf, dimensionsText, vendorsText } from "@inventory/catalog-web/Items/ItemText.rules"
import { Code } from "@inventory/ui/Code.component"
import { day, when } from "@inventory/ui/Dates.rules"
import type { ListColumn } from "@inventory/ui/ListTable.component"
import { ListTable } from "@inventory/ui/ListTable.component"
import { NotSet } from "@inventory/ui/NotSet.component"

import { formatWhole } from "../primitives/CellFormat.rules.ts"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { todaysRows } from "./TodaysTable.atoms.ts"

const column = (id: keyof typeof widths, rest: Omit<ListColumn<StoredItem>, "id" | "label" | "width">): ListColumn<StoredItem> => ({
  id,
  label: labels[id],
  width: O.some(widths[id][0]),
  ...rest
})

const none = { cell: O.none(), title: O.none() }
const yesNo = (value: boolean) => (value ? "Yes" : "No")

// Each column's `blank` is the Items page's (`ItemsPage.screen.tsx`, its cards' `blank`): a phone card leaves off the
// line of a value the item does not have, never "Not set".
const columns: ReadonlyArray<ListColumn<StoredItem>> = [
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
    cell: O.some((row) => `${formatWhole(row.quantityOnHand)} ${row.uom}`),
    title: O.none()
  }),
  column("reorderPoint", {
    align: "right",
    value: O.some((row) => O.getOrElse(row.reorderPoint, () => -1)),
    blank: (row) => O.isNone(row.reorderPoint),
    cell: O.some((row) =>
      O.match(row.reorderPoint, { onNone: () => <NotSet />, onSome: (point) => `${formatWhole(point)} ${row.uom}` })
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
    value: O.some((row) => O.getOrElse(O.map(row.firstReceivedOn, DateTime.formatIsoDateUtc), () => "")),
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
    value: O.some((row) => O.getOrElse(O.map(discontinuedOn(row.stocking), DateTime.formatIsoDateUtc), () => "")),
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
    cell: O.some((row) => (
      <span title={`${when(row.createdAt)} · ${row.createdBy}`}>
        {day(row.createdAt, DateTime.nowUnsafe())} · {row.createdBy}
      </span>
    )),
    title: O.none(),
    searchable: false
  })
]

const columnsAtom = Atom.make(columns)

/**
 * Today's table over the selected sample's rows.
 *
 * @category components
 */
export const TodaysTable = () => (
  <>
    <p className="px-4 text-sm text-muted-foreground sm:px-9">
      A held list over the same rows, not the Items page: it pins Name and pages, opens in the file's order, and has no
      edit column. Items pins nothing, opens on SKU ascending, and shows every row here.
    </p>
    <ListTable
      caption="Items, today's table"
      columns={columnsAtom}
      rows={todaysRows}
      rowKey={(row) => row.id}
      empty="No items yet."
      searchLabel="Search items"
    />
  </>
)
