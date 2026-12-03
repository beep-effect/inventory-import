/**
 * One match's take-back as the draft reads it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

/** One match's take-back as the draft reads it: the revision the match wrote, and the rows it names. */
export class TakenBackAt extends S.Opaque<TakenBackAt, { readonly brand: unique symbol }>()(
  S.Struct({ revision: S.Int, rows: S.Array(S.String) }).annotate({
    description: "The match revision and rows whose decisions it took back"
  })
) {}
export declare namespace TakenBackAt {
  export interface Encoded {
    readonly revision: number
    readonly rows: ReadonlyArray<string>
  }
}
