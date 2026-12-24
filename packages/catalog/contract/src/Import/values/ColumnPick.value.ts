/**
 * A file column that fills a field: where it is, what it is headed, and a few of its values.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * A file column that fills a field
 *
 * **Details**
 *
 * A file column that fills a field: where it is, what it is headed, and a few of its values.
 *
 * @see {@link ColumnPick.Encoded} for fields such as `index` and `header`
 * @category models
 */
export class ColumnPick extends S.Opaque<ColumnPick, { readonly brand: unique symbol }>()(
  S.Struct({
    index: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "The file column's position, from 0" })
    ),
    header: S.String.pipe(S.annotateKey({ description: "That column's heading" })),
    examples: S.Array(S.String)
      .check(S.isMaxLength(5))
      .pipe(S.annotateKey({ description: "A few values from that column, to check the match by eye" }))
  }).pipe($I.annotate("ColumnPick", { description: "A file column that fills a field" }))
) {}

export declare namespace ColumnPick {
  /**
   * The encoded value of `ColumnPick`, written out.
   *
   * @see {@link ColumnPick} for the schema that checks fields such as `index` and `header`
   * @category models
   */
  export interface Encoded {
    readonly index: number
    readonly header: string
    readonly examples: ReadonlyArray<string>
  }
}
