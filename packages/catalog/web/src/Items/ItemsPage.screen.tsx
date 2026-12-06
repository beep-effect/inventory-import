/**
 * The Items page reads its table from the address and shows the corresponding catalog rows.
 *
 * @packageDocumentation
 */

import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { maxSearch, maxSearchWords } from "@inventory/catalog-contract/Item/values/ItemSearchText.value"
import { discontinuedOn } from "@inventory/catalog-contract/Item/values/Stocking.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"
import { wordsLeftOut } from "@inventory/catalog-domain/Item/ItemSearch.rules"
import { member } from "@inventory/client/Member.atoms"
import { sayError } from "@inventory/client/SayError.rules"
import { hasRole } from "@inventory/kernel/Role"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import {
  PageHeader,
  PageHeaderActions,
  PageHeaderContent,
  PageHeaderLine,
  PageHeaderTitle
} from "@inventory/ui/PageHeader.component"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { navigate } from "@inventory/ui/Route.browser"
import { TableSearch } from "@inventory/ui/TableSearch.component"
import { TableSkeleton } from "@inventory/ui/TableSkeleton.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import { DataTable } from "@inventory/ui/components/data-table/data-table"
import { DataTableCards } from "@inventory/ui/components/data-table/data-table-cards"
import { DataTablePagination } from "@inventory/ui/components/data-table/data-table-pagination"
import { DataTableToolbar } from "@inventory/ui/components/data-table/data-table-toolbar"
import { useDataTable } from "@inventory/ui/hooks/use-data-table"

import { TableAssistant } from "../Assistant/TableAssistant.component.tsx"
import { ViewState } from "../Assistant/values/ViewState.value.ts"
import { resultOf } from "../Catalog/Drawn.rules.ts"
import { wholeNumber } from "../Import/ImportWords.rules.ts"
import { VendoredTable } from "./DataTable.rules.ts"
import { skeletonColumns } from "./ItemColumnLayout.data.ts"
import { columnCatalog, firstFits, itemColumnsOf, itemFacets, keptColumns } from "./ItemColumns.atoms.ts"
import { ItemEditor } from "./ItemEditor.component.tsx"
import { itemsPage, itemsQuestion } from "./Items.atoms.ts"
import { filterTooLongSentence, searchTooLongSentence } from "./ItemsAsked.rules.ts"
import { ItemsTableMenus, ItemsTableQuickFilters } from "./ItemsTable.component.tsx"

/**
 * The items the organization has now, a page at a time. The server sorts and filters them (one question in the
 * address, one answer with a page of rows and the page count), so a long list is never sent whole to be sorted
 * here. Items are created by confirming an import.
 *
 * @category constructors
 */
export function ItemsPage() {
  const narrow = useAtomValue(isNarrow)
  const signedIn = useAtomValue(member)
  const canImport = O.exists(signedIn, (actor) => hasRole(actor.role, "editor"))
  // The table writes its state into the address and the question for the server is read from the same address,
  // so the two cannot disagree.
  const { searching, config, query } = useAtomValue(itemsQuestion)
  const pageRead = useAtomValue(itemsPage)
  const page = resultOf(pageRead)
  const askPageAgain = useAtomRefresh(itemsPage)
  const facetsRead = useAtomValue(itemFacets)
  const facets = resultOf(facetsRead)

  const found = facets.data
  const columns = useAtomValue(itemColumnsOf(canImport))

  const rows = page.data.pipe(
    O.map((data) => data.data),
    O.match({ onNone: A.empty, onSome: (rows) => rows })
  )
  // The columns shown at first are the ones the page has room for (`fitting`). On a phone the rows are cards, one
  // line a value: there is room for all of them.
  const fits = useAtomValue(firstFits)
  // Columns the assistant hid or showed come back after a refresh; the address keeps the sort and the filters.
  const kept = useAtomValue(keptColumns)
  const catalog = useAtomValue(columnCatalog)
  const { table } = useDataTable({
    data: A.fromIterable(rows),
    columns,
    config,
    pageCount: VendoredTable.pageCount(O.map(page.data, (data) => data.pageCount)),
    urlState: true,
    initialState: {
      columnVisibility: O.match(kept, { onNone: () => ({ ...fits }), onSome: (kept) => ({ ...fits, ...kept }) })
    },
    // Items are read here, never acted on in bulk: no row can be selected.
    enableRowSelection: false,
    getRowId: (item) => item.id
  })

  const total = O.map(page.data, (data) => data.total)
  const all = O.map(found, (data) => data.total)
  const searched = query.globalFilter
  const leftOut = wordsLeftOut(searched)
  // A question the server would refuse is not asked: the page names the limit and the way back.
  const tooLong = searchTooLongSentence(searched).pipe(
    O.map((sentence) => ({ sentence, clear: "search" as const })),
    O.orElse(() => O.map(filterTooLongSentence(query.filters), (sentence) => ({ sentence, clear: "filters" as const })))
  )
  // While searching with no order chosen, the line says how the rows are ordered: no heading shows it.
  const order = searching && A.isReadonlyArrayEmpty(query.sorting) ? ", best matches first" : ""
  // The header's line: a bar of its own height while the count is on its way, nothing once the page failed.
  const line = O.match(total, {
    onNone: () => (O.isNone(page.error) && O.isNone(tooLong) ? <PageHeaderLine loading /> : null),
    onSome: (total) => {
      const counted = O.match(all, {
        onNone: () => `${wholeNumber.format(total)} ${total === 1 ? "item" : "items"}`,
        onSome: (all) =>
          total !== all
            ? `${wholeNumber.format(total)} of ${wholeNumber.format(all)} items`
            : `${wholeNumber.format(total)} ${total === 1 ? "item" : "items"}`
      })
      return (
        <PageHeaderLine>
          {`${counted}${total > 0 ? order : ""}${leftOut > 0 ? `; searched by the first ${maxSearchWords} words` : ""}`}
        </PageHeaderLine>
      )
    }
  })

  const clearSearch = () => table.setGlobalFilter("")
  const filtered = A.isReadonlyArrayNonEmpty(query.filters)
  // The table stays with its header; one row says what found nothing and offers the way back.
  const empty = searching ? (
    <span>
      No items match “{searched}”{filtered ? " with these filters" : ""}.{" "}
      <Button variant="link" size="sm" onClick={clearSearch}>
        Clear the search
      </Button>
    </span>
  ) : (
    "No items match these filters."
  )
  const toolbar = (
    <DataTableToolbar
      table={table}
      quick={[]}
      search={
        <TableSearch
          table={table}
          placeholder="Search items"
          working={page.updating}
          maxLength={maxSearch}
          shortcutHint={!narrow}
          className={narrow ? "w-auto min-w-0 flex-1" : "w-80"}
        />
      }
    >
      <ItemsTableQuickFilters table={table} />
      <ItemsTableMenus table={table} />
      <TableAssistant
        table={{
          atoms: table.atoms,
          setSorting: (next) => table.setSorting([...next]),
          setColumnFilters: (next) => table.setColumnFilters([...next]),
          setColumnVisibility: (next) => table.setColumnVisibility(next),
          setGlobalFilter: (next) => table.setGlobalFilter(next)
        }}
        name="Items"
        columns={catalog}
        searchable
        opened={ViewState.make({ sorting: [], filters: [], visibility: fits, search: "" })}
      />
    </DataTableToolbar>
  )
  // A card has no empty lines: a value the item does not have is left off it.
  // The cards' `blank` sets the order: the column first, then the row.
  const blank: {
    (item: StoredItem): (columnId: string) => boolean
    (columnId: string, item: StoredItem): boolean
  } = dual(2, (columnId: string, item: StoredItem): boolean =>
    // The aisle label is the item's own, not a column of the file, so it is not a `Field`.
    columnId === "aisleLabel"
      ? O.isNone(item.aisleLabel)
      : O.exists(S.decodeUnknownOption(Field)(columnId), (field) =>
          Field.matchOrElse(
            field,
            {
              reorderPoint: () => O.isNone(item.reorderPoint),
              tags: () => A.isReadonlyArrayEmpty(item.tags),
              firstReceivedOn: () => O.isNone(item.firstReceivedOn),
              discontinuedOn: () => O.isNone(discontinuedOn(item.stocking)),
              dimensions: () => O.isNone(item.dimensions),
              vendors: () => A.isReadonlyArrayEmpty(item.vendors)
            },
            () => false
          )
        )
  )

  return (
    <div className="flex h-full flex-col">
      <PageHeader>
        <PageHeaderContent>
          <PageHeaderTitle>Items</PageHeaderTitle>
          {line}
        </PageHeaderContent>
        {/* A viewer cannot import: the button would lead to a screen that says so. */}
        {canImport ? (
          <PageHeaderActions>
            <Button onClick={() => navigate("/", { replace: false })}>Import a file</Button>
          </PageHeaderActions>
        ) : null}
      </PageHeader>
      {O.isSome(tooLong) ? (
        <div className="px-4 sm:px-9">
          <Alert>
            <AlertTitle>The items were not read</AlertTitle>
            <AlertDescription>
              {tooLong.value.sentence}
              {tooLong.value.clear === "search" ? (
                <Button variant="outline" size="sm" onClick={clearSearch}>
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
      ) : O.isSome(page.error) ? (
        <div className="px-4 sm:px-9">
          <Alert variant="destructive">
            <AlertTitle>The items could not be loaded</AlertTitle>
            <AlertDescription>
              {sayError(page.error.value, { fields: {} }).sentence}
              <ReferenceLine reference={sayError(page.error.value, { fields: {} }).reference} />
              <Button variant="outline" size="sm" onClick={askPageAgain}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        </div>
      ) : O.isNone(page.data) ? (
        <TableSkeleton caption="Items" columns={skeletonColumns} />
      ) : O.contains(all, 0) ? (
        <p className="px-4 py-8 text-center text-sm text-muted-foreground sm:px-9">
          {canImport ? "No items yet. Import a file to create them." : "No items yet. An editor imports them."}
        </p>
      ) : narrow ? (
        // As narrow as a phone: the same page of rows as cards, with the table's own search and filters above and
        // its paging under them, so nothing is wider than the screen. Cards have no headings to sort by, so on a
        // phone the Sort menu is the way to order them.
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="px-3 pb-2">{toolbar}</div>
          <DataTableCards
            table={table}
            label="Items"
            empty={empty}
            blank={blank}
            hide={["edit"]}
            {...(canImport ? { actions: (item: StoredItem) => <ItemEditor item={item} trigger="Button" /> } : {})}
          />
          <div className="px-4 py-2">
            <DataTablePagination table={table} />
          </div>
        </div>
      ) : (
        // The gutters are the page's; the table fills what is left and scrolls inside its own frame.
        <div className="flex min-h-0 flex-1 flex-col px-4 pb-3 sm:px-9">
          <DataTable table={table} stickyHeader aria-label="Items" className="min-h-0 flex-1" empty={empty}>
            {toolbar}
          </DataTable>
        </div>
      )}
    </div>
  )
}
