import { dataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
import * as A from "effect/Array"

import { expect, it } from "vitest"
import { makeTable } from "./support/Table.twin.ts"

it.each([31, 32])("finds and highlights matches across %s columns", (count) => {
  const last = `column-${count - 1}`
  const columns = A.makeBy(count, (index) => ({
    id: `column-${index}`,
    accessorFn: (row: { readonly position: number }) => (row.position === index ? "brass" : "")
  }))
  const table = makeTable({
    features: dataGridFeatures,
    data: [{ position: 0 }, { position: count - 1 }],
    columns,
    enableSearch: true
  })
  const first = { rowId: "0", columnId: "column-0" }
  const end = { rowId: "1", columnId: last }
  const highlights = () =>
    A.flatMap(A.fromIterable(table.getSearchMatchesByRowId()), ([rowId, columns]) =>
      A.map(A.fromIterable(columns), (columnId) => ({ rowId, columnId }))
    )

  table.openSearch()
  table.setSearchQuery("brass")
  expect(table.getSearchMatches()).toEqual([first, end])
  expect(highlights()).toEqual([first, end])
  expect(table.getActiveSearchMatch()).toEqual(first)
  table.goToNextSearchMatch()
  expect(table.getActiveSearchMatch()).toEqual(end)
  table.goToNextSearchMatch()
  expect(table.getActiveSearchMatch()).toEqual(first)

  table.setColumnVisibility({ [last]: false })
  expect(table.getSearchMatches()).toEqual([first])
  expect(highlights()).toEqual([first])
  expect(table.getActiveSearchMatch()).toEqual(first)
})
