import * as A from "effect/Array"
import * as S from "effect/Schema"

import { filterFn_includesString } from "@tanstack/react-table"
import { expect, it } from "vitest"

import { dataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"

import { everyWord } from "../src/internal/ListSearch.rules.ts"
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

const row = (id: string, name: string, category: string, hidden: string, notes: string) =>
  FixtureRow.make({ id, name, category, hidden, notes })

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
      row("both", "CoSt", "rUlE", "", ""),
      row("missing", "cost", "other", "", ""),
      row("hidden", "cost", "other", "rule", ""),
      row("nonsearchable", "cost", "other", "", "rule")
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
      row("both", "brass", "parts", "active", ""),
      row("name", "brass", "tools", "active", ""),
      row("category", "steel", "parts", "active", ""),
      row("neither", "steel", "tools", "active", ""),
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
