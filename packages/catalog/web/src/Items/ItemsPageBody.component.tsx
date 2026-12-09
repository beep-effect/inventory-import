/**
 * What the Items page shows under its header: a question it did not ask, a page that could not be loaded, its
 * skeleton, no items yet, or the items as a table (cards on a phone).
 *
 * @packageDocumentation
 */

import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import type { ReactTable } from "@tanstack/react-table"
import type * as React from "react"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { sayError } from "@inventory/client/SayError.rules"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import { DataTable } from "@inventory/ui/components/data-table/data-table"
import { DataTableCards } from "@inventory/ui/components/data-table/data-table-cards"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { DataTablePagination } from "@inventory/ui/components/data-table/data-table-pagination"

import { skeletonColumns } from "./ItemColumnLayout.data.ts"
import { ItemEditor } from "./ItemEditor.component.tsx"
import { itemsPage } from "./Items.atoms.ts"
import type { TooLong } from "./ItemsPage.rules.ts"
import { itemBlank } from "./ItemsPage.rules.ts"

/**
 * The Items table, whether the reader may import, the question not asked, why the page failed, whether a page is in,
 * how many items there are, the search, and the toolbar.
 *
 * @category models
 */
export type ItemsPageBodyProps = {
  readonly table: ReactTable<DataTableFeatures, StoredItem, unknown>
  readonly canImport: boolean
  readonly tooLong: O.Option<TooLong>
  readonly error: O.Option<unknown>
  readonly loaded: boolean
  readonly all: O.Option<number>
  readonly searching: boolean
  readonly searched: string
  readonly filtered: boolean
  readonly toolbar: React.ReactNode
}

/**
 * The question not asked, and the table whose search or filters clear it.
 *
 * @category models
 */
type NotAskedProps = { readonly tooLong: TooLong; readonly table: ItemsPageBodyProps["table"] }

function NotAsked(props: NotAskedProps) {
  const { table } = props
  return (
    <div className="px-4 sm:px-9">
      <Alert>
        <AlertTitle>The items were not read</AlertTitle>
        <AlertDescription>
          {props.tooLong.sentence}
          {props.tooLong.clear === "search" ? (
            <Button variant="outline" size="sm" onClick={() => table.setGlobalFilter("")}>
              Clear the search
            </Button>
          ) : (
            <Button variant="outline" size="sm" onClick={() => table.resetColumnFilters()}>
              Clear the filters
            </Button>
          )}
        </AlertDescription>
      </Alert>
    </div>
  )
}

/**
 * Why the page could not be loaded.
 *
 * @category models
 */
type NotLoadedProps = { readonly error: unknown }

function NotLoaded(props: NotLoadedProps) {
  const askAgain = useAtomRefresh(itemsPage)
  const said = sayError(props.error, { fields: {} })
  return (
    <div className="px-4 sm:px-9">
      <Alert variant="destructive">
        <AlertTitle>The items could not be loaded</AlertTitle>
        <AlertDescription>
          {said.sentence}
          <ReferenceLine reference={said.reference} />
          <Button variant="outline" size="sm" onClick={askAgain}>
            Try again
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  )
}

/**
 * What found nothing, and the table whose search clears it.
 *
 * @category models
 */
type NothingFoundProps = Pick<ItemsPageBodyProps, "table" | "searching" | "searched" | "filtered">

// The table stays with its header; one row says what found nothing and offers the way back.
function NothingFound(props: NothingFoundProps) {
  return props.searching ? (
    <span>
      No items match “{props.searched}”{props.filtered ? " with these filters" : ""}.{" "}
      <Button variant="link" size="sm" onClick={() => props.table.setGlobalFilter("")}>
        Clear the search
      </Button>
    </span>
  ) : (
    "No items match these filters."
  )
}

/**
 * The items, as cards on a phone and as a table elsewhere.
 *
 * @category models
 */
type ItemsProps = Omit<ItemsPageBodyProps, "tooLong" | "error" | "loaded" | "all">

function Items(props: ItemsProps) {
  const narrow = useAtomValue(isNarrow)
  const { table } = props
  const empty = <NothingFound {...props} />
  // The gutters are the page's; the table fills what is left and scrolls inside its own frame.
  if (!narrow)
    return (
      <div className="flex min-h-0 flex-1 flex-col px-4 pb-3 sm:px-9">
        <DataTable table={table} stickyHeader aria-label="Items" className="min-h-0 flex-1" empty={empty}>
          {props.toolbar}
        </DataTable>
      </div>
    )
  // As narrow as a phone: the same page of rows as cards, with the table's own search and filters above and its
  // paging under them, so nothing is wider than the screen. Cards have no headings to sort by, so on a phone the
  // Sort menu is the way to order them.
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-3 pb-2">{props.toolbar}</div>
      <DataTableCards
        table={table}
        label="Items"
        empty={empty}
        blank={itemBlank}
        hide={["edit"]}
        {...(props.canImport ? { actions: (item: StoredItem) => <ItemEditor item={item} trigger="Button" /> } : {})}
      />
      <div className="px-4 py-2">
        <DataTablePagination table={table} />
      </div>
    </div>
  )
}

/**
 * The first that holds: the question not asked, the page not loaded, its skeleton, no items yet, or the items.
 *
 * @category constructors
 */
export function ItemsPageBody(props: ItemsPageBodyProps) {
  if (O.isSome(props.tooLong)) return <NotAsked tooLong={props.tooLong.value} table={props.table} />
  if (O.isSome(props.error)) return <NotLoaded error={props.error.value} />
  if (!props.loaded) return <TableSkeleton caption="Items" columns={skeletonColumns} />
  if (O.contains(props.all, 0))
    return (
      <p className="px-4 py-8 text-center text-sm text-muted-foreground sm:px-9">
        {props.canImport ? "No items yet. Import a file to create them." : "No items yet. An editor imports them."}
      </p>
    )
  return <Items {...props} />
}
