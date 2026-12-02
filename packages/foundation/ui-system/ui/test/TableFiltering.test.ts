import * as A from "effect/Array"
import * as S from "effect/Schema"

import { filterFn_includesString } from "@tanstack/react-table"
import { expect, it } from "vitest"

import { everyWord } from "@inventory/ui/ListSearch.rules"
import { dataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"

import { filterFixture } from "./support/Filter.fixture.ts"
import { makeTable } from "./support/Table.twin.ts"

class FixtureRow extends S.Opaque<FixtureRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.String.annotateKey({ description: "The row identifier used in filtered results" }),
    name: S.String.annotateKey({ description: "The name searched by global and column filters" }),
    category: S.String.annotateKey({ description: "The category searched by global and column filters" }),
    hidden: S.String.annotateKey({ description: "Text in a column that can be hidden" }),
    notes: S.String.annotateKey({ description: "Text in a column excluded from global search" })
  }).annotate({ description: "A held-list row used to exercise global and column filtering." })
) {}

const columns = [
  { accessorKey: "name", enableColumnFilter: true },
  { accessorKey: "category", enableColumnFilter: true },
  { accessorKey: "hidden" },
  { accessorKey: "notes", enableGlobalFilter: false }
]
const rowId = (row: FixtureRow) => row.id

it.each([
  ["rule cost", ["both"]],
  ["  rUlE	  CoSt ", ["both"]],
  [" 	  ", ["both", "missing", "hidden", "nonsearchable"]],
  [42, ["both", "missing", "hidden", "nonsearchable"]]
])("matches %j against visible searchable columns", (globalFilter, expected) => {
  const table = makeTable({
    features: dataTableFeatures,
    data: [
      FixtureRow.make({ id: "both", name: "CoSt", category: "rUlE", hidden: "", notes: "" }),
      FixtureRow.make({ id: "missing", name: "cost", category: "other", hidden: "", notes: "" }),
      FixtureRow.make({ id: "hidden", name: "cost", category: "other", hidden: "rule", notes: "" }),
      FixtureRow.make({ id: "nonsearchable", name: "cost", category: "other", hidden: "", notes: "rule" })
    ],
    columns,
    getRowId: rowId,
    enableGlobalFilter: true,
    globalFilterFn: everyWord<FixtureRow>,
    initialState: { columnVisibility: { hidden: false }, globalFilter }
  })
  expect(A.map(table.getFilteredRowModel().rows, (row) => row.id)).toEqual(expected)
})

it("global search is required for both AND and OR column filters", () => {
  const columnFilters = [
    filterFixture({ id: "name", value: "brass", variant: "text", operator: "iLike", filterId: "name-0" }),
    filterFixture({ id: "category", value: "parts", variant: "text", operator: "iLike", filterId: "category-0" })
  ]
  const table = makeTable({
    features: dataTableFeatures,
    data: [
      FixtureRow.make({ id: "both", name: "brass", category: "parts", hidden: "active", notes: "" }),
      FixtureRow.make({ id: "name", name: "brass", category: "tools", hidden: "active", notes: "" }),
      FixtureRow.make({ id: "category", name: "steel", category: "parts", hidden: "active", notes: "" }),
      FixtureRow.make({ id: "neither", name: "steel", category: "tools", hidden: "active", notes: "" }),
      FixtureRow.make({ id: "without-global-match", name: "brass", category: "parts", hidden: "archived", notes: "" })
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

it.each([{ variant: "unsupported" }, { operator: "unsupported" }])(
  "rejects invalid filter fixture fields %j",
  (patch) => {
    expect(() =>
      filterFixture({
        id: "name",
        filterId: "name-0",
        variant: "text",
        operator: "iLike",
        value: "brass",
        ...patch
      })
    ).toThrow()
  }
)

it("reads a plain filter given straight to the table as a filter of its column's kind", () => {
  const table = makeTable({
    features: dataTableFeatures,
    data: [
      FixtureRow.make({ id: "brass", name: "Brass hinge", category: "parts", hidden: "", notes: "" }),
      FixtureRow.make({ id: "steel", name: "Steel hinge", category: "parts", hidden: "", notes: "" })
    ],
    columns,
    getRowId: rowId,
    initialState: { columnFilters: [{ id: "name", value: "brass" }] }
  })
  expect(table.getColumnFilterItems()).toMatchObject([{ id: "name", variant: "text", value: "brass" }])
  expect(A.map(table.getFilteredRowModel().rows, (row) => row.id)).toEqual(["brass"])
})
