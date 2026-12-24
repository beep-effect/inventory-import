/**
 * The saved draft of a review as the store holds it, and the draft with nothing stored.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as O from "effect/Option"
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
 * One row's saved decision as a store reads it back: the decision, who made it (name and member id), the revision it
 * was saved at, and who last saved the row and on which revision. A row stored before who last saved it was kept has
 * no one: it cannot say, and is never the sender's.
 *
 * @see {@link SavedDecisionRow.Encoded} for fields such as `rowId` and `decision`
 * @category models
 */
export class SavedDecisionRow extends S.Opaque<SavedDecisionRow, { readonly brand: unique symbol }>()(
  S.Struct({
    rowId: S.String,
    decision: RowDecision,
    author: S.String,
    authorId: S.String,
    savedAt: S.Finite,
    lastSavedBy: S.Option(S.String),
    lastSavedOn: S.Finite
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
    readonly savedAt: number
    readonly lastSavedBy: O.Option<string>
    readonly lastSavedOn: number
  }
}

/**
 * The saved draft, its authors and save revisions.
 *
 * **Details**
 *
 * The saved draft of a review, who last decided each row, and the revision that decision was saved at: a row decided
 * again, even to the same decision by way of another, has a later one (0 for a row saved before this was kept).
 * `authors` holds names, for the screen and the confirm's words; `deciders` holds the members' ids, which tell people
 * apart: a row that waited is judged by whose decision is stored, and a name is not unique.
 *
 * @see {@link StoredDecisions.Encoded} for fields such as `decisions` and `authors`
 * @category models
 */
export class StoredDecisions extends S.Opaque<StoredDecisions, { readonly brand: unique symbol }>()(
  S.Struct({
    decisions: SavedDecisions.pipe(S.withConstructorDefault(Effect.succeed(R.empty()))),
    authors: S.Record(S.String, S.String).pipe(S.withConstructorDefault(Effect.succeed(R.empty<string, string>()))),
    deciders: S.Record(S.String, S.String).pipe(S.withConstructorDefault(Effect.succeed(R.empty<string, string>()))),
    savedAt: S.Record(S.String, S.Finite).pipe(S.withConstructorDefault(Effect.succeed(R.empty<string, number>()))),
    lastSavedBy: S.Record(S.String, S.String)
      .annotateKey({
        description:
          "Who last saved each row (member id), even when that save changed nothing. A row stored before this was kept has no entry; never the sender by default."
      })
      .pipe(S.withConstructorDefault(Effect.succeed(R.empty<string, string>()))),
    lastSavedOn: S.Record(S.String, S.Finite)
      .annotateKey({
        description:
          "The draft revision each row's last save was made on, before that save moved it: a later screen is from after it."
      })
      .pipe(S.withConstructorDefault(Effect.succeed(R.empty<string, number>()))),
    saves: S.Int.pipe(
      S.annotateKey({ description: "How many saves have named a row; none for an import that is not stored." }),
      S.withDecodingDefaultKey(Effect.succeed(0)),
      S.withConstructorDefault(Effect.succeed(0))
    )
  }).pipe($I.annotate("StoredDecisions", { description: "The saved draft, its authors and save revisions." }))
) {
  /**
   * The saved draft from its rows as a store reads them, and the count of saves when the import is stored.
   *
   * **Example** (Count no saves when the draft has no saved rows)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { StoredDecisions } from "@inventory/catalog-domain/Import/values/StoredDecisions.value"
   *
   * StoredDecisions.fromRows({ rows: [], saves: O.none() }).saves // => 0
   * ```
   */
  static readonly fromRows = (stored: {
    readonly rows: ReadonlyArray<SavedDecisionRow>
    readonly saves: O.Option<number>
  }): StoredDecisions => {
    const byRow = <B>(value: (row: SavedDecisionRow) => B): Record<string, B> =>
      R.fromIterableWith(stored.rows, (row) => [row.rowId, value(row)] as const)
    return StoredDecisions.make({
      decisions: byRow((row) => row.decision),
      authors: byRow((row) => row.author),
      deciders: byRow((row) => row.authorId),
      savedAt: byRow((row) => row.savedAt),
      lastSavedBy: R.fromEntries(
        A.filterMap(
          stored.rows,
          Filter.fromPredicateOption((row) => O.map(row.lastSavedBy, (id) => [row.rowId, id] as const))
        )
      ),
      lastSavedOn: byRow((row) => row.lastSavedOn),
      ...R.getSomes({ saves: stored.saves })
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
    readonly savedAt: { readonly [x: string]: number }
    readonly lastSavedBy: { readonly [x: string]: string }
    readonly lastSavedOn: { readonly [x: string]: number }
    readonly saves?: number
  }
}

/**
 * Nothing stored: a draft with no decision, read by nobody.
 *
 * @category constants
 */
export const noStoredDecisions: StoredDecisions = StoredDecisions.make({})
