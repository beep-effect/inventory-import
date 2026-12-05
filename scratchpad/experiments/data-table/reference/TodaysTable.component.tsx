/**
 * The "Today's" reference tab: the design system's own `ListTable` over the same rows and today's Items columns (their
 * headings, widths, cells' words and the Category and UoM quick filters), so each region of the derived table can be
 * compared with today's. It is a held list, not the Items page: its first column is pinned (Items pins none), it pages
 * (the page footer is the one removal), it opens in the file's order (Items opens on SKU ascending), it has no edit
 * column, its counts are over all rows, and its empty row is the held list's. The tab says so above the table.
 *
 * @packageDocumentation
 */
import * as Atom from "effect/reactivity/Atom"

import { ListTable } from "@inventory/ui/ListTable.component"

import { todaysColumns } from "./TodaysColumns.data.tsx"
import { todaysRows } from "./TodaysTable.atoms.ts"

const columnsAtom = Atom.make(todaysColumns)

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
