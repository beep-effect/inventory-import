/**
 * The column's lowest and highest value as a number filter on a slider keeps them: read as the filter is drawn until
 * it first opens, then kept from each opening.
 *
 * @packageDocumentation
 */

import type * as O from "effect/Option"
import * as S from "effect/Schema"

import { $I } from "../internal/identity.ts"

/**
 * What a slider filter keeps of its column's bounds.
 *
 * **Details**
 *
 * What a slider filter keeps of its column's bounds: `Unopened`, nothing yet (the bounds are read as the filter is
 * drawn), or `Opened`, the bounds as they were when the filter last opened (none when no row had a value).
 *
 * @see {@link KeptBounds.Encoded} for the cases tagged `Unopened` and `Opened`
 * @category models
 */
export const KeptBounds = S.TaggedUnion({
  Unopened: {},
  Opened: {
    bounds: S.Option(S.Tuple([S.Finite, S.Finite])).pipe(
      S.annotateKey({ description: "The column's lowest and highest value when the filter last opened." })
    )
  }
}).pipe($I.annotate("KeptBounds", { description: "What a slider filter keeps of its column's bounds." }))

export type KeptBounds = typeof KeptBounds.Type

export declare namespace KeptBounds {
  /**
   * Encoded form of {@link KeptBounds}.
   *
   * @see {@link KeptBounds} for the schema that checks the cases tagged `Unopened` and `Opened`
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Unopened" }
    | { readonly _tag: "Opened"; readonly bounds: O.Option<readonly [number, number]> }
}
