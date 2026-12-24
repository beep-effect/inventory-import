/**
 * A column of a skeleton table: its heading when the page knows it, its width as the real table has it, and whether
 * its values sit at the right.
 *
 * @packageDocumentation
 */

import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * The heading, width and alignment of a loading table column.
 *
 * **Details**
 *
 * A column of a skeleton table: its heading when the page knows it, and its width as the real table has it.
 *
 * @see {@link SkeletonColumn.Encoded} for fields such as `label` and `width`
 * @category models
 */
export class SkeletonColumn extends S.Opaque<SkeletonColumn, { readonly brand: unique symbol }>()(
  S.Struct({
    label: S.Option(S.String).annotateKey({ description: "The column heading, if known" }),
    width: S.declare(P.isNumber).pipe(
      S.annotateKey({ description: "Fixed width in pixels, when supplied" }),
      S.OptionFromOptionalKey
    ),
    // literal-case: CSS text-align's word, passed as it is to the kit's sticky-table align
    align: S.Literal("right").pipe(
      S.annotateKey({ description: "Right alignment for numeric cells" }),
      S.OptionFromOptionalKey
    )
  }).pipe($I.annotate("SkeletonColumn", { description: "The heading, width and alignment of a loading table column." }))
) {
  /** The least room the column takes: its width, or 240 pixels for the column that takes what is left. */
  static minimumWidth(column: SkeletonColumn): number {
    return O.match(column.width, { onNone: () => 240, onSome: identity })
  }

  static readonly decodeResult = S.decodeResult(SkeletonColumn)
  static readonly encodeResult = S.encodeResult(SkeletonColumn)
}

export declare namespace SkeletonColumn {
  /**
   * A column as a page writes it: the heading as an Option, the width and the alignment left out when not given.
   *
   * @see {@link SkeletonColumn} for the schema that checks fields such as `label` and `width`
   * @category models
   */
  export interface Encoded {
    readonly label: O.Option<string>
    readonly width?: number
    // literal-case: CSS text-align's word, as the schema above
    readonly align?: "right"
  }
}
