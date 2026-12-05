/**
 * Held-list matching across visible searchable columns.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import type { RowData, Row as TableRow } from "@tanstack/react-table"

import { withStatics } from "@beep/schema/SchemaUtils"

import type { DataTableFeatures } from "./components/data-table/data-table-features.ts"
import { SearchText } from "./values/SearchText.value.ts"

const SearchKey = S.String.pipe(S.decode(SchemaTransformation.toLowerCase()))
  .annotate({
    description: "Case-insensitive list search comparison key."
  })
  .pipe(
    withStatics((schema) => ({
      decodeOption: S.decodeOption(schema)
    }))
  )

const SearchTokens = SearchKey.pipe(
  S.decodeTo(
    S.Array(S.NonEmptyString),
    SchemaTransformation.transform({
      decode: (text): ReadonlyArray<string> => A.filter(Str.split(/\s+/)(text), Str.isNonEmpty),
      encode: (words) => A.join(words, " ")
    })
  ),
  S.catchDecoding(() => Effect.succeedSome(A.empty<string>()))
)
  .annotate({ description: "Lowercase words from a held-list query, or no words for a non-string query." })
  .pipe(
    withStatics((schema) => ({
      decodeUnknownResult: S.decodeUnknownResult(schema)
    }))
  )

const matchTokens: {
  (
    _columnId: string,
    words: ReadonlyArray<string>
  ): <Row extends RowData>(row: TableRow<DataTableFeatures, Row>) => boolean
  <Row extends RowData>(row: TableRow<DataTableFeatures, Row>, _columnId: string, words: ReadonlyArray<string>): boolean
} = dual(
  3,
  <Row extends RowData>(
    row: TableRow<DataTableFeatures, Row>,
    _columnId: string,
    words: ReadonlyArray<string>
  ): boolean => {
    if (A.isReadonlyArrayEmpty(words)) return true
    // The row's text is put together each time it is asked for, and nothing of it is kept: these lists are held whole
    // and are short (the server sends at most a few thousand rows), and the table keeps each cell's value itself.
    const found = SearchKey.decodeOption(
      A.join(
        A.map(
          A.filter(row.table.getVisibleLeafColumns(), (column) => column.getCanGlobalFilter()),
          (column) => SearchText.fromUnknown(row.getValue(column.id))
        ),
        " "
      )
    )
    return O.exists(found, (found) => A.every(words, (word) => Str.includes(word)(found)))
  }
)

/**
 * Matches each query word against the visible, searchable cells of a held list.
 *
 * @category predicates
 */
export const everyWord = Object.assign(matchTokens, {
  resolveFilterValue: (value: unknown) => Result.getOrThrowWith(SearchTokens.decodeUnknownResult(value), identity)
})
