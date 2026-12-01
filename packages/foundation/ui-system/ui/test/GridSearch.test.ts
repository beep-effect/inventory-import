import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as S from "effect/Schema"

import { expect, it, vi } from "vitest"

import { dataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
import type { DataChangeDetails } from "@inventory/ui/components/data-grid/data-grid-types"

import { makeTable } from "./support/Table.twin.ts"

class GridRow extends S.Opaque<GridRow, { readonly brand: unique symbol }>()(
  S.Struct({
    position: S.Natural.annotateKey({
      description: "The zero-based column of the row's primary search match"
    })
  }).annotate({ description: "A row positioned to exercise search across a wide grid." })
) {}

it.each([31, 32])("finds and highlights matches across %s columns", (count) => {
  const middle = Math.floor(count / 2)
  const last = `column-${count - 1}`
  const columns = A.makeBy(count, (index) => ({
    id: index === 0 ? "z" : index === middle ? "a" : `column-${index}`,
    accessorFn: (row: GridRow) => (row.position === index || (row.position === 0 && index === middle) ? "brass" : "")
  }))
  const table = makeTable({
    features: dataGridFeatures,
    data: [GridRow.make({ position: 0 }), GridRow.make({ position: count - 1 })],
    columns,
    enableSearch: true
  })
  const first = { rowId: "0", columnId: "z" }
  const second = { rowId: "0", columnId: "a" }
  const end = { rowId: "1", columnId: last }
  const highlights = () =>
    A.sortWith(
      A.map(A.fromIterable(table.getSearchMatchesByRowId()), ([id, columns]) => ({
        id,
        columns: A.sort(columns, Order.String)
      })),
      (row: { readonly id: string }) => row.id,
      Order.String
    )

  table.openSearch()
  table.setSearchQuery("brass")
  expect(table.getSearchMatches()).toEqual([first, second, end])
  expect(highlights()).toEqual([
    { id: "0", columns: [second.columnId, first.columnId] },
    { id: "1", columns: [last] }
  ])
  expect(table.getActiveSearchMatch()).toEqual(first)
  table.goToNextSearchMatch()
  expect(table.getActiveSearchMatch()).toEqual(second)
  table.goToNextSearchMatch()
  expect(table.getActiveSearchMatch()).toEqual(end)
  table.goToNextSearchMatch()
  expect(table.getActiveSearchMatch()).toEqual(first)

  table.setSearchQuery(" BRASS ")
  expect(table.getSearchMatches()).toEqual([first, second, end])
  expect(table.getActiveSearchMatch()).toEqual(first)
  table.goToNextSearchMatch()
  expect(table.getActiveSearchMatch()).toEqual(second)
  table.goToNextSearchMatch()
  expect(table.getActiveSearchMatch()).toEqual(end)

  table.goToNextSearchMatch()
  expect(table.getActiveSearchMatch()).toEqual(first)

  table.setColumnVisibility({ [second.columnId]: false })
  expect(table.getSearchMatches()).toEqual([first, end])
  expect(highlights()).toEqual([
    { id: "0", columns: [first.columnId] },
    { id: "1", columns: [last] }
  ])
  expect(table.getActiveSearchMatch()).toEqual(first)
})

class EditRow extends S.Opaque<EditRow, { readonly brand: unique symbol }>()(
  S.Struct({
    first: S.String.annotateKey({ description: "Text in the first editable cell" }),
    last: S.String.annotateKey({ description: "Text in the last editable cell" })
  }).annotate({ description: "A row whose search match can move between cells." })
) {}

it.each([31, 32])("moves the match and highlight after a committed edit across %s columns", (count) => {
  const columns = [
    { id: "first", accessorFn: (row: EditRow) => row.first },
    ...A.makeBy(count - 2, (index) => ({ id: `column-${index}`, accessorFn: () => "" })),
    { id: "last", accessorFn: (row: EditRow) => row.last }
  ]
  const onDataChange = vi.fn((data: EditRow[]): void => {
    table.setOptions((options) => ({ ...options, data }))
  })
  const table = makeTable({
    features: dataGridFeatures,
    data: [EditRow.make({ first: "brass", last: "" })],
    columns,
    enableSearch: true,
    onDataChange: dual(2, (data: EditRow[], _details: DataChangeDetails<EditRow>): void => onDataChange(data))
  })
  const highlights = () => O.map(MutableHashMap.get(table.getSearchMatchesByRowId(), "0"), A.fromIterable)
  table.openSearch()
  table.setSearchQuery("brass")
  expect(table.getSearchMatches()).toEqual([{ rowId: "0", columnId: "first" }])
  expect(highlights()).toEqual(O.some(["first"]))

  table.updateCells({ rowId: "0", values: { first: "", last: "brass" } }, {})
  expect(onDataChange).toHaveBeenCalledOnce()
  expect(table.getSearchQuery()).toBe("brass")
  expect(table.getSearchMatches()).toEqual([{ rowId: "0", columnId: "last" }])
  expect(highlights()).toEqual(O.some(["last"]))
})
