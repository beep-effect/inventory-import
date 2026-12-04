/**
 * Development only, at /gallery/grid: the data grid with each editor that takes typing (text, number, url, long text),
 * once as a plain column and once as a column with its own `cell`, which shows that cell until the person edits.
 * `bun run grid:keys` (the app CLI's `journey grid-keys`) types on every one of them in a real browser and reads what the grid
 * stored from the list under it. No screen uses the grid today; this page is what holds its typing to what is typed.
 *
 * @packageDocumentation
 */

import { useAtom } from "@effect/atom-react"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as R from "effect/Record"

import { DataGrid } from "@inventory/ui/components/data-grid/data-grid"
import type { DataChangeDetails } from "@inventory/ui/components/data-grid/data-grid-types"
import { useDataGrid } from "@inventory/ui/components/data-grid/use-data-grid"

import { rows } from "./GridGallery.atoms.ts"
import { columns } from "./GridGallery.data.ts"
import type { GridRow } from "./values/GridRow.value.ts"

const rowId = (each: GridRow) => each.id

/**
 * The grid, and under it every value it holds, each as its type and its text in quotes.
 *
 * @category programs
 */
export default function GridGallery() {
  const [data, setData] = useAtom(rows)
  const { table, ...grid } = useDataGrid({
    data: A.copy(data),
    columns,
    getRowId: rowId,
    onDataChange: dual(2, (next: GridRow[], _details: DataChangeDetails<GridRow>): void => setData(next))
  })
  return (
    <main className="flex flex-col gap-4 p-4">
      <h1 className="text-lg font-semibold">Data grid: typing on a cell</h1>
      <DataGrid {...grid} table={table} height={320} />
      <ul className="grid grid-cols-4 gap-1 font-mono text-xs">
        {A.flatMap(data, (each) =>
          A.map(
            A.filter(R.toEntries(each), ([key]) => key !== "id"),
            ([key, value]) => (
              <li key={`${each.id}.${key}`} data-stored={`${each.id}.${key}`}>
                {`${each.id}.${key} ${typeof value} "${String(value)}"`}
              </li>
            )
          )
        )}
      </ul>
    </main>
  )
}
