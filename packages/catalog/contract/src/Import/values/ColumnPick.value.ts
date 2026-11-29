// A file column that fills a field: where it is, what it is headed, and a few of its values.
import * as S from "effect/Schema"

/** A file column that fills a field: where it is, what it is headed, and a few of its values. */
export const ColumnPick = S.Struct({
  index: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
    S.annotateKey({ description: "The file column's position, from 0" })
  ),
  header: S.String.pipe(S.annotateKey({ description: "That column's heading" })),
  examples: S.Array(S.String)
    .check(S.isMaxLength(5))
    .pipe(S.annotateKey({ description: "A few values from that column, to check the match by eye" }))
}).annotate({ identifier: "ColumnPick", description: "A file column that fills a field" })
/** The decoded value of `ColumnPick`. */
export type ColumnPick = typeof ColumnPick.Type
