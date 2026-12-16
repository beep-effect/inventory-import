/**
 * The Items table: the page of rows the server answered with, the columns the reader may see, and the columns shown
 * at first.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { useDataTable } from "@inventory/ui/hooks/use-data-table"

import { VendoredTable } from "./DataTable.rules.ts"
import { firstFits, itemColumnsOf, keptColumns } from "./ItemColumns.atoms.ts"
import type { itemsTable } from "./ItemsTable.data.ts"

/**
 * The table of one page of items, kept in the address. The columns shown at first are the ones the page has room for;
 * columns the assistant hid or showed come back after a refresh, and the address keeps the sort and the filters.
 *
 * @category constructors
 */
export function useItemsTable(input: {
  readonly canImport: boolean
  readonly config: typeof itemsTable
  readonly rows: ReadonlyArray<StoredItem>
  readonly pageCount: O.Option<number>
}) {
  const columns = useAtomValue(itemColumnsOf(input.canImport))
  // On a phone the rows are cards, one line a value: there is room for all of them.
  const fits: R.ReadonlyRecord<string, boolean> = useAtomValue(firstFits)
  const kept = useAtomValue(keptColumns)
  return useDataTable({
    data: A.fromIterable(input.rows),
    columns,
    config: input.config,
    pageCount: VendoredTable.pageCount(input.pageCount),
    urlState: true,
    initialState: {
      columnVisibility: O.match(kept, {
        onNone: () => ({ ...fits }),
        onSome: (kept) => R.union(fits, kept, (_, saved) => saved)
      })
    },
    // Items are read here, never acted on in bulk: no row can be selected.
    enableRowSelection: false,
    getRowId: (item) => item.id
  }).table
}
