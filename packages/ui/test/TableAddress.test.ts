import { dataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import * as A from "effect/Array"
import * as S from "effect/Schema"
import { makeTable } from "./support/Table.twin.ts"
import { createDataTableConfig } from "@inventory/ui/components/data-table/data-table-config"
import type { ColumnFilterItem } from "@inventory/ui/components/data-table/data-table-types"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"
import { afterEach, expect, it, vi } from "vitest"
import { location } from "../src/Route.atoms.ts"
import { dataTableAtoms, dataTableStore } from "../src/hooks/use-data-table.ts"

const config = createDataTableConfig({ columns: { name: { variant: "text" }, category: { variant: "select" } } })

const table = () => {
  let current = new URL("https://inventory.test/items?page=3")
  const go = (_state: unknown, _title: string, to: string) => {
    current = new URL(to, current)
  }
  vi.stubGlobal("window", {
    get location() {
      return current
    },
    history: { pushState: go, replaceState: go },
    addEventListener: () => undefined,
    removeEventListener: () => undefined
  })
  const registry = AtomRegistry.make({ defaultIdleTTL: 400 })
  const instance = "items-address"
  const atoms = dataTableAtoms(instance)
  registry.mount(location)
  registry.mount(atoms.query)
  registry.mount(atoms.filters)
  registry.mount(atoms.draft)
  registry.mount(atoms.pause)
  return {
    store: dataTableStore({ registry, instance, config, urlState: true }),
    query: () => current.search,
    dispose: () => registry.dispose()
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it("cancels a queued name filter when cleared back to the current address", () => {
  vi.useFakeTimers()
  const { store, query, dispose } = table()
  const typed: ColumnFilterItem = { id: "name", value: "brass", variant: "text", operator: "iLike", filterId: "name-0" }
  store.onColumnFiltersChange([typed])
  expect(store.now().columnFilters).toEqual([typed])
  vi.advanceTimersByTime(150)
  store.onColumnFiltersChange([])
  expect(store.now().columnFilters).toEqual([])
  vi.advanceTimersByTime(300)
  expect(query()).toBe("?page=3")
  expect(store.now().pagination.pageIndex).toBe(2)
  expect(store.now().urlFilters).toEqual([])
  dispose()
})

class SelectedRow extends S.Opaque<SelectedRow, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String, category: S.String }).annotate({ description: "A category selection fixture row." })
) {}

it("restores a copied selection with commas and quotes and filters the same rows", () => {
  const { store, query, dispose } = table()
  const value = ["Nuts, bolts", 'Washers "wide"']
  const selected: ColumnFilterItem = {
    id: "category",
    variant: "select",
    operator: "inArray",
    value,
    filterId: "category-0"
  }
  store.onColumnFiltersChange([selected])
  const copiedLink = query()
  expect(copiedLink).toContain("category=")
  expect(store.now().urlFilters).toEqual([expect.objectContaining({ id: "category", operator: "inArray", value })])
  const client = makeTable({
    features: dataTableFeatures,
    columns: [{ accessorKey: "category", enableColumnFilter: true }],
    data: [
      SelectedRow.make({ id: "comma", category: "Nuts, bolts" }),
      SelectedRow.make({ id: "quote", category: 'Washers "wide"' }),
      SelectedRow.make({ id: "partial", category: "Nuts" })
    ],
    getRowId: (row) => row.id,
    initialState: { columnFilters: store.now().urlFilters }
  })
  expect(A.map(client.getFilteredRowModel().rows, (row) => row.id)).toEqual(["comma", "quote"])
  dispose()
})
