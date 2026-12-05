/**
 * How far the reader worker has got, as the page decodes it: rows read, and how many there are once known.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { RowEstimate, rowsOf } from "../../Upload/values/RowEstimate.value.ts"
import { $I } from "../../internal/identity.ts"

/**
 * Progress decoded at worker receipt: a natural count of rows read, and the total as nothing yet, an estimate or a
 * count. A count with no total, or a negative count, is refused here rather than folded into "unknown".
 */
export class ReaderProgress extends S.Opaque<ReaderProgress, { readonly brand: unique symbol }>()(
  // The wire as the worker posts it: a total of null while unknown, `exact` once it is counted, never beyond it.
  S.Struct({
    rowsRead: S.Natural,
    rowsAbout: S.NullOr(S.Natural),
    exact: S.Boolean
  })
    .check(
      S.makeFilter(({ exact, rowsAbout, rowsRead }) => !exact || (P.isNotNull(rowsAbout) && rowsRead <= rowsAbout))
    )
    .pipe(
      S.decodeTo(
        S.Struct({
          rowsRead: S.Natural.annotateKey({ description: "Rows read, including the heading" }),
          rows: S.toType(RowEstimate).annotateKey({
            description: "Nothing yet while a workbook opens, an estimate while a CSV is read, then the count"
          })
        }),
        SchemaTransformation.transform({
          decode: ({ rowsRead, rowsAbout, exact }) => ({
            rowsRead,
            rows: rowsOf({ rowsAbout: O.fromNullOr(rowsAbout), exact })
          }),
          encode: ({ rowsRead, rows }) =>
            RowEstimate.match(rows, {
              Unknown: () => ({ rowsRead, rowsAbout: null, exact: false }),
              About: ({ n }) => ({ rowsRead, rowsAbout: n, exact: false }),
              Counted: ({ n }) => ({ rowsRead, rowsAbout: n, exact: true })
            })
        })
      ),
      $I.annotate("ReaderProgress", { description: "Progress decoded from the reader worker" })
    )
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownOption = S.decodeUnknownOption(this)
}
export declare namespace ReaderProgress {
  export interface Encoded {
    readonly rowsRead: number
    readonly rowsAbout: number | null
    readonly exact: boolean
  }
}
