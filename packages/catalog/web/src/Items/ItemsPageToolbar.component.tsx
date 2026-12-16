/**
 * The Items table's toolbar: search, the quick filters, the sort and filter menus, and the table assistant.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"

import type { ReactTable } from "@tanstack/react-table"

import { maxSearch } from "@inventory/catalog-contract/Item/values/ItemSearchText.value"
import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"
import { isNarrow } from "@inventory/ui/ContentWidth.atoms"
import { TableSearch } from "@inventory/ui/TableSearch.component"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import { DataTableToolbar } from "@inventory/ui/components/data-table/data-table-toolbar"

import { TableAssistant } from "../Assistant/TableAssistant.component.tsx"
import { ViewState } from "../Assistant/values/ViewState.value.ts"
import { columnCatalog, firstFits } from "./ItemColumns.atoms.ts"
import { ItemsTableMenus, ItemsTableQuickFilters } from "./ItemsTable.component.tsx"

/**
 * The Items table, and whether a page is being asked again.
 *
 * @category models
 */
export type ItemsPageToolbarProps = {
  readonly table: ReactTable<DataTableFeatures, StoredItem, unknown>
  readonly working: boolean
}

/**
 * Search the items, filter and sort them, or ask the assistant to change the view.
 *
 * @category constructors
 */
export function ItemsPageToolbar(props: ItemsPageToolbarProps) {
  const { table } = props
  const narrow = useAtomValue(isNarrow)
  const fits = useAtomValue(firstFits)
  const catalog = useAtomValue(columnCatalog)
  return (
    <DataTableToolbar
      table={table}
      quick={[]}
      search={
        <TableSearch
          table={table}
          placeholder="Search items"
          working={props.working}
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
}
