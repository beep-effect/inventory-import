/**
 * The server revision associated with each row of a review draft.
 *
 * @packageDocumentation
 */

import type * as R from "effect/Record"
import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The server revision associated with each row of a review draft
 *
 * **Details**
 *
 * Each row key maps to the integer revision the server assigned to that row.
 *
 * @see {@link RevisionByRow.Encoded} for the revision numbers keyed by row
 * @category models
 */
export const RevisionByRow = S.Record(S.String, S.Int).pipe(
  $I.annotate("RevisionByRow", { description: "The server revision associated with each row of a review draft" })
)
export type RevisionByRow = typeof RevisionByRow.Type
export declare namespace RevisionByRow {
  /**
   * Server revisions indexed by row key as carried with a draft update.
   *
   * @see {@link RevisionByRow} for the schema that checks the revision numbers keyed by row
   * @category models
   */
  export type Encoded = R.ReadonlyRecord<string, number>
}
