/**
 * The Items table reads filters, sorting and pagination from the address.
 *
 * @packageDocumentation
 */

import { itemPageSizes } from "@inventory/catalog-contract/Item/ItemQuery.payload"
import { createDataTableConfig } from "@inventory/ui/components/data-table/data-table-config"

/**
 * What the Items table can be sorted and filtered by, and how its state reads in the address
 * (`?page=2&sort=...&category=...`). The ids are the server's: a column listed here with a
 * `variant` can be filtered, and one with `enableSorting: false` gets no sort menu.
 */
const tableOptions = {
  columns: {
    name: { variant: "text" },
    sku: { variant: "text" },
    category: { variant: "select" },
    uom: { variant: "select" },
    unitCost: { variant: "number" },
    quantityOnHand: { variant: "number" },
    reorderPoint: {},
    aisleLabel: { enableSorting: false },
    shelfCode: { enableSorting: false },
    isActive: { variant: "select", enableSorting: false },
    lotTracked: { variant: "select", enableSorting: false },
    tags: { enableSorting: false },
    firstReceivedOn: {},
    discontinuedOn: { enableSorting: false },
    dimensions: { enableSorting: false },
    vendors: { enableSorting: false },
    createdAt: {},
    edit: { enableSorting: false }
  },
  defaultPageSize: 20,
  pageSizeOptions: itemPageSizes,
  // The one search box: its words are in the address as `search`, like the filters.
  enableGlobalFilter: true
} as const
// The order the server gives when it is asked for none, said out loud so the SKU heading shows it.
/**
 * The inventory table configuration with SKU as its initial sort.
 *
 * @category constants
 */
export const itemsTable = createDataTableConfig({ ...tableOptions, defaultSorting: [{ id: "sku", desc: false }] })
// While searching, no order chosen means best matches first: no heading claims an order the rows do not have.
/**
 * The inventory table configuration that preserves the order of search results.
 *
 * @category constants
 */
export const searchedTable = createDataTableConfig({ ...tableOptions, defaultSorting: [] })
