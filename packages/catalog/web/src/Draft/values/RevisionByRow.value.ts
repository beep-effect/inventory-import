/**
 * The server revision associated with each row of a review draft.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/** The server revision associated with each row of a review draft. */
export const RevisionByRow = S.Record(S.String, S.Int)
/** The decoded row map. */
export type RevisionByRow = typeof RevisionByRow.Type
/** The row map on the wire. */
export declare namespace RevisionByRow {
  /**
   * Server revisions indexed by row key as carried with a draft update.
   *
   * @category models
   */
  export type Encoded = Readonly<Record<string, number>>
}
