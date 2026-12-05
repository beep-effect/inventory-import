/**
 * The columns of a skeleton table: as a page writes them, as the data table's frame takes them, and the columns of a
 * table whose page has not loaded yet.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { SkeletonColumn } from "./values/SkeletonColumn.value.ts"

const readColumn = S.decodeResult(SkeletonColumn)
const writeColumn = S.encodeResult(SkeletonColumn)

/**
 * A column as a page writes it, as the data table's frame skeleton takes it: only what is given.
 *
 * @category getters
 */
export const frameColumnOf = (input: SkeletonColumn.Encoded) => {
  const { label, width, align } = Result.getOrThrowWith(readColumn(input), identity)
  return { ...R.getSomes({ label }), ...R.getSomes({ width }), ...R.getSomes({ align }) }
}

/**
 * Columns for a table whose page has not loaded yet, read: the first 240 pixels, the next 120, the last the rest.
 *
 * @category constructors
 */
export const loadingColumns = (count: number): ReadonlyArray<SkeletonColumn> =>
  count >= 1
    ? A.makeBy(count, (index) =>
        SkeletonColumn.make({
          label: O.none(),
          width: index === count - 1 ? O.none() : O.some(index === 0 ? 240 : 120),
          align: O.none()
        })
      )
    : []

/**
 * Columns for a table whose page has not loaded yet: widths only, as many as such a table usually has.
 *
 * @category converting
 */
export const someColumns = (count: number): ReadonlyArray<SkeletonColumn.Encoded> =>
  A.map(loadingColumns(count), (column) => Result.getOrThrowWith(writeColumn(column), identity))
