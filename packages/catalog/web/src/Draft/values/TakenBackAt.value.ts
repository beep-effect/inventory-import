/**
 * One match's take-back as the draft reads it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The match revision and rows whose decisions it took back
 *
 * **Details**
 *
 * One match's take-back as the draft reads it: the revision the match wrote, and the rows it names.
 *
 * @see {@link TakenBackAt.Encoded} for the `revision` and `rows` fields
 * @category models
 */
export class TakenBackAt extends S.Opaque<TakenBackAt, { readonly brand: unique symbol }>()(
  S.Struct({ revision: S.Int, rows: S.Array(S.String) }).pipe(
    $I.annotate("TakenBackAt", {
      description: "The match revision and rows whose decisions it took back"
    })
  )
) {}
export declare namespace TakenBackAt {
  /**
   * The encoded form accepted by the `TakenBackAt` schema, with `revision`, `rows`.
   *
   * @see {@link TakenBackAt} for the schema that checks the `revision` and `rows` fields
   * @category models
   */
  export interface Encoded {
    readonly revision: number
    readonly rows: ReadonlyArray<string>
  }
}
