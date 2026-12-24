/**
 * A field that began to read another column at a match, and the column it read before. The one thing not to break: a
 * pick of the column a field already reads is no move.
 *
 * **Details**
 *
 * decision: 2026-11-21-record-only-changed-column-matches
 *
 * @packageDocumentation
 */

import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { absentAsNone, nullAsNone } from "@beep/schema/Wire"

import { $I } from "../../internal/identity.ts"
import { Field } from "../../values/Field.value.ts"

const ColumnIndex = S.Int.check(S.isGreaterThanOrEqualTo(0))

type MoveParts = {
  readonly at: number
  readonly was: O.Option<number>
  readonly column: O.Option<number>
  readonly knownFrom: O.Option<number>
}

/**
 * True when the field reads another column than it did, and the revision `was` is known from comes before the move: a
 * move to the column the field already reads would change which decisions apply while saying nothing moved.
 */
const movesItsField = S.makeFilter(
  (move: MoveParts) =>
    !Eq.equals(move.was, move.column) &&
    O.match(move.knownFrom, { onNone: () => true, onSome: (from) => from < move.at }),
  {
    title: "A move moves its field",
    description: "The field reads another column than it did, and `knownFrom` is a revision before the move",
    expected: "a move to another column, known from a revision before it"
  }
)

/**
 * A field that began to read another column at a match, and the column it read before
 *
 * **Details**
 *
 * A field that began to read another column at a match: the field matched by hand, when its column changed, and any
 * field the match moved off its column (a field read by its heading moves to its next heading match when a person gives
 * that column to another field). A pick of the column a field already reads is no move. Stored with the draft, oldest first, never sent to a screen. It is how the server knows, exactly and after
 * any number of matches, which column a field read at a past revision: the `was` of the first move after that
 * revision, or the column it reads now when there is none; and when a field last moved, so a decision made before
 * that is not applied.
 *
 * **Example** (Moving unit cost from column five to seven at revision twelve)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import * as O from "effect/Option"
 * import { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"
 *
 * const read = S.decodeEffect(ColumnMove.toWrite)
 * const move = await Effect.runPromise(read({ field: "unitCost", at: 12, was: 5, column: 7 }))
 * move.was // => O.some(5)
 * move.column // => O.some(7)
 * move.at // => 12
 * ```
 *
 * @see {@link ColumnMove.Encoded} for fields such as `field` and `at`
 * @category models
 */
export class ColumnMove extends S.Opaque<ColumnMove, { readonly brand: unique symbol }>()(
  S.Struct({
    field: Field.annotateKey({ description: "The field that moved" }),
    at: S.Int.check(S.isGreaterThanOrEqualTo(1)).annotateKey({
      description: "The revision the match moved the draft to: the first revision on which the field reads `column`"
    }),
    was: ColumnIndex.pipe(nullAsNone({ description: "The column the field read before the match; null for none" })),
    column: ColumnIndex.pipe(nullAsNone({ description: "The column the field reads from `at` on; null for none" })),
    knownFrom: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(
      absentAsNone({
        description:
          "Only on the first move of a field matched before moves were kept: the revision of that match, the first one `was` is known for. Absent when `was` is known for every revision since the move before"
      })
    )
  }).pipe(
    $I.annotate("ColumnMove", {
      description: "A field that began to read another column at a match, and the column it read before"
    })
  )
) {
  /**
   * A move as a match writes it: the field reads another column than it did, and `knownFrom`, when there, is a
   * revision before the move. Checked where a move is made, not where one is read, so a draft stored before still opens.
   *
   * **Details**
   *
   * decision: 2026-12-01-stored-import-records-new-writes-checked-old-read-leniently
   */
  static readonly toWrite = ColumnMove.check(movesItsField)

  static readonly decodeEffect = S.decodeEffect(this)
  static readonly is = S.is(this)
}
export declare namespace ColumnMove {
  /**
   * `ColumnMove` on the wire.
   *
   * @see {@link ColumnMove} for the schema that checks fields such as `field` and `at`
   * @category models
   */
  export interface Encoded {
    readonly field: Field.Encoded
    readonly at: number
    readonly was: number | null
    readonly column: number | null
    readonly knownFrom?: number
  }
}
