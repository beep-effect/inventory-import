import { dataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import type { ColumnFilterItem } from "@inventory/ui/components/data-table/data-table-types"
import { filterFn_includesString } from "@tanstack/react-table"
import * as A from "effect/Array"
import * as S from "effect/Schema"
import { expect, it } from "vitest"
import { everyWord } from "../src/internal/ListSearch.rules.ts"
import { makeTable } from "./support/Table.twin.ts"

class FixtureRow extends S.Opaque<FixtureRow, { readonly brand: unique symbol }>()(
  S.Struct({ id: S.String, name: S.String, category: S.String, hidden: S.String, notes: S.String })
) {}

const row = (id: string, name: string, category: string, hidden: string, notes: string) =>
  FixtureRow.make({ id, name, category, hidden, notes })

const columns = [
  { accessorKey: "name", enableColumnFilter: true },
  { accessorKey: "category", enableColumnFilter: true },
  { accessorKey: "hidden" },
  { accessorKey: "notes", enableGlobalFilter: false }
]
const rowId = (row: FixtureRow) => row.id

it("held lists require every word in visible searchable columns", () => {
  const table = makeTable({
    features: dataTableFeatures,
    data: [
      row("both", "cost", "rule", "", ""),
      row("missing", "cost", "other", "", ""),
      row("hidden", "cost", "other", "rule", ""),
      row("nonsearchable", "cost", "other", "", "rule")
    ],
    columns,
    getRowId: rowId,
    enableGlobalFilter: true,
    globalFilterFn: everyWord<FixtureRow>,
    initialState: { columnVisibility: { hidden: false }, globalFilter: "RULE cost" }
  })
  expect(A.map(table.getFilteredRowModel().rows, (row) => row.id)).toEqual(["both"])
})

it("global search is required for both AND and OR column filters", () => {
  const columnFilters: ColumnFilterItem[] = [
    { id: "name", value: "brass", variant: "text", operator: "iLike", filterId: "name-0" },
    { id: "category", value: "parts", variant: "text", operator: "iLike", filterId: "category-0" }
  ]
  const table = makeTable({
    features: dataTableFeatures,
    data: [
      row("both", "brass", "parts", "active", ""),
      row("name", "brass", "tools", "active", ""),
      row("category", "steel", "parts", "active", ""),
      row("without-global-match", "brass", "parts", "archived", "")
    ],
    columns,
    getRowId: rowId,
    enableGlobalFilter: true,
    globalFilterFn: filterFn_includesString,
    initialState: { columnFilters, globalFilter: "active" }
  })
  const ids = () => A.map(table.getFilteredRowModel().rows, (row) => row.id)
  expect(ids()).toEqual(["both"])
  table.setJoinOperator("or")
  expect(ids()).toEqual(["both", "name", "category"])
})
