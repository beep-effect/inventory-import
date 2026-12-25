/**
 * The saved draft of a review as the store holds it, and the draft with nothing stored.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"

import { $I } from "../../internal/identity.ts"

/**
 * One row's saved decision, as a store reads it back
 *
 * **Details**
 *
 * One row's saved decision as a store reads it back: the decision, and who made it (name and member id).
 *
 * @see {@link SavedDecisionRow.Encoded} for fields such as `rowId` and `decision`
 * @category models
 */
export class SavedDecisionRow extends S.Opaque<SavedDecisionRow, { readonly brand: unique symbol }>()(
  S.Struct({
    rowId: S.String,
    decision: RowDecision,
    author: S.String,
    authorId: S.String
  }).pipe($I.annotate("SavedDecisionRow", { description: "One row's saved decision, as a store reads it back" }))
) {}
export declare namespace SavedDecisionRow {
  /**
   * The `SavedDecisionRow` shape as it is encoded.
   *
   * @see {@link SavedDecisionRow} for the schema that checks fields such as `rowId` and `decision`
   * @category models
   */
  export interface Encoded {
    readonly rowId: string
    readonly decision: RowDecision.Encoded
    readonly author: string
    readonly authorId: string
  }
}

/**
 * The saved draft and who last decided each row.
 *
 * **Details**
 *
 * `authors` holds names, for the screen and the confirm's words; `deciders` holds the members' ids, which tell people
 * apart, since a name is not unique.
 *
 * @see {@link StoredDecisions.Encoded} for fields such as `decisions` and `authors`
 * @category models
 */
export class StoredDecisions extends S.Opaque<StoredDecisions, { readonly brand: unique symbol }>()(
  S.Struct({
    decisions: SavedDecisions.pipe(S.withConstructorDefault(Effect.succeed(R.empty()))),
    authors: S.Record(S.String, S.String).pipe(S.withConstructorDefault(Effect.succeed(R.empty<string, string>()))),
    deciders: S.Record(S.String, S.String).pipe(S.withConstructorDefault(Effect.succeed(R.empty<string, string>())))
  }).pipe($I.annotate("StoredDecisions", { description: "The saved draft and who last decided each row." }))
) {
  /**
   * The saved draft from its rows as a store reads them.
   *
   * **Example** (Hold no decision when the draft has no saved rows)
   *
   * ```ts
   * import { StoredDecisions } from "@inventory/catalog-domain/Import/values/StoredDecisions.value"
   *
   * StoredDecisions.fromRows({ rows: [] }).decisions // => {}
   * ```
   */
  static readonly fromRows = (stored: { readonly rows: ReadonlyArray<SavedDecisionRow> }): StoredDecisions => {
    const byRow = <B>(value: (row: SavedDecisionRow) => B): Record<string, B> =>
      R.fromIterableWith(stored.rows, (row) => [row.rowId, value(row)] as const)
    return StoredDecisions.make({
      decisions: byRow((row) => row.decision),
      authors: byRow((row) => row.author),
      deciders: byRow((row) => row.authorId)
    })
  }

  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly is = S.is(this)
}
export declare namespace StoredDecisions {
  /**
   * The `StoredDecisions` shape as it is encoded.
   *
   * @see {@link StoredDecisions} for the schema that checks fields such as `decisions` and `authors`
   * @category models
   */
  export interface Encoded {
    readonly decisions: SavedDecisions.Encoded
    readonly authors: { readonly [x: string]: string }
    readonly deciders: { readonly [x: string]: string }
  }
}

/**
 * Nothing stored: a draft with no decision, read by nobody.
 *
 * @category constants
 */
export const noStoredDecisions: StoredDecisions = StoredDecisions.make({})
