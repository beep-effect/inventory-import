/**
 * Held-list matching across visible searchable columns.
 *
 * @packageDocumentation
 */
import type { FilterFn, RowData } from "@tanstack/react-table"
import type { DataTableFeatures } from "@inventory/ui/components/data-table/data-table-features"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

const SearchKey = S.String.pipe(S.decode(SchemaTransformation.toLowerCase())).annotate({
  description: "Case-insensitive list search comparison key."
})
const readSearchKey = S.decodeOption(SearchKey)

/** Matches each query word against the visible, searchable cells of a held list. */
export const everyWord = <Row extends RowData>(...args: Parameters<FilterFn<DataTableFeatures, Row>>): boolean => {
  const [row, _columnId, filterValue] = args
  const words = O.map(readSearchKey(P.isString(filterValue) ? filterValue : ""), (text) =>
    A.filter(Str.split(/\s+/)(text), Str.isNonEmpty)
  )
  if (O.exists(words, A.isReadonlyArrayEmpty)) return true
  // The row's text is put together each time it is asked for, and nothing of it is kept: these lists are held whole
  // and are short (the server sends at most a few thousand rows), and the table keeps each cell's value itself.
  const found = readSearchKey(
    A.join(
      A.map(
        A.filter(row.table.getVisibleLeafColumns(), (column) => column.getCanGlobalFilter()),
        (column) => {
          const value = row.getValue(column.id)
          return P.isString(value) || P.isNumber(value) ? String(value) : ""
        }
      ),
      " "
    )
  )
  return O.exists(words, (words) => O.exists(found, (found) => A.every(words, (word) => Str.includes(word)(found))))
}
