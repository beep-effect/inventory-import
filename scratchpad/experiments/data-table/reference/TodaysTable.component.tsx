/**
 * The "Today's" reference tab: the design system's own `ListTable` over the same rows and today's Items columns (their
 * headings, widths, cells' words and the Category and UoM quick filters), so each region of the derived table can be
 * compared with today's. It is a held list, not the Items page: its first column is pinned, it pages from 25 rows, its
 * counts are over all rows, and its empty row is the held list's.
 *
 * @packageDocumentation
 */
import * as A from "effect/Array"
import * as BigDecimal from "effect/BigDecimal"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import { categoryWords } from "@inventory/catalog-contract/values/Category.value"
import { labels, widths } from "@inventory/catalog-web/Items/ItemColumnLayout.data"
import { costOf, dimensionsText, vendorsText } from "@inventory/catalog-web/Items/ItemText.rules"
import { Code } from "@inventory/ui/Code.component"
import { when } from "@inventory/ui/Dates.rules"
import type { ListColumn } from "@inventory/ui/ListTable.component"
import { ListTable } from "@inventory/ui/ListTable.component"
import { NotSet } from "@inventory/ui/NotSet.component"

import { formatWhole } from "../primitives/CellFormat.rules.ts"
import type { ItemRow } from "../source/ItemsSource.service.ts"
import { todaysRows } from "./TodaysTable.atoms.ts"

const column = (id: keyof typeof widths, rest: Omit<ListColumn<ItemRow>, "id" | "label" | "width">): ListColumn<ItemRow> => ({
  id,
  label: labels[id],
  width: O.some(widths[id][0]),
  ...rest
})

const none = { cell: O.none(), title: O.none() }
const yesNo = (value: boolean) => (value ? "Yes" : "No")

const columns: ReadonlyArray<ListColumn<ItemRow>> = [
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
    cell: O.some((row) =>
      O.match(row.reorderPoint, { onNone: () => <NotSet />, onSome: (point) => `${formatWhole(point)} ${row.uom}` })
    ),
    title: O.none()
  }),
  column("lotTracked", { ...none, value: O.some((row) => yesNo(row.lotTracked)), sortable: false }),
  column("tags", {
    value: O.some((row) => A.join(row.tags, ", ")),
    cell: O.some((row) => (A.isReadonlyArrayEmpty(row.tags) ? <NotSet /> : A.join(row.tags, ", "))),
    title: O.none(),
    sortable: false
  }),
  column("firstReceivedOn", {
    value: O.some((row) => O.getOrElse(row.firstReceivedOn, () => "")),
    cell: O.some((row) =>
      O.match(row.firstReceivedOn, {
        onNone: () => <NotSet />,
        onSome: (day) => <span className="tabular-nums">{day}</span>
      })
    ),
    title: O.none()
  }),
  column("dimensions", {
    value: O.some((row) => O.match(row.dimensions, { onNone: () => "", onSome: dimensionsText })),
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
    value: O.some((row) => when(row.createdAt)),
    cell: O.some((row) => `${when(row.createdAt)} · ${row.createdBy}`),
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
  <ListTable
    caption="Items, today's table"
    columns={columnsAtom}
    rows={todaysRows}
    rowKey={(row) => row.id}
    empty="No items yet."
    searchLabel="Search items"
  />
)
