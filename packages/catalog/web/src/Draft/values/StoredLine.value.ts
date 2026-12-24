/**
 * One row's line above the review, as this browser keeps it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"
import { StoredDecision } from "./StoredDecision.value.ts"
import { StoredSide } from "./StoredSide.value.ts"

/**
 * One row's line above the review, as this browser keeps it
 *
 * **Details**
 *
 * One row's line as this browser keeps it: `theirs` left out where nobody decided the row since.
 *
 * @see {@link StoredLine.Encoded} for the `sides` and `theirs` fields
 * @category models
 */
export class StoredLine extends S.Opaque<StoredLine, { readonly brand: unique symbol }>()(
  S.Struct({
    sides: S.Array(StoredSide),
    theirs: StoredDecision.pipe(S.OptionFromOptionalKey)
  }).pipe(
    $I.annotate("StoredLine", {
      description: "One row's line above the review, as this browser keeps it"
    })
  )
) {}
export declare namespace StoredLine {
  /**
   * The encoded form accepted by the `StoredLine` schema, with `sides`, `theirs`.
   *
   * @see {@link StoredLine} for the schema that checks the `sides` and `theirs` fields
   * @category models
   */
  export interface Encoded {
    readonly sides: ReadonlyArray<StoredSide.Encoded>
    readonly theirs?: StoredDecision.Encoded
  }
}
