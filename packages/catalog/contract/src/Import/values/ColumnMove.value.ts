/**
 * A field that began to read another column at a match, and the column it read before. The one thing not to break: a
 * pick of the column a field already reads is no move.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { absentAsNone, nullAsNone } from "@inventory/kernel/Wire"

import { Field } from "../../values/Field.value.ts"

const ColumnIndex = S.Int.check(S.isGreaterThanOrEqualTo(0))

/**
 * A field that began to read another column at a match: the field matched by hand, when its column changed, and any
 * field the match moved off its column (a field read by its heading moves to its next heading match when a person gives
 * that column to another field). A pick of the column a field already reads is no move (Benjamin, 2026-11-21, "Only
 * when it changes"). Stored with the draft, oldest first, never sent to a screen. It is how the server knows, exactly and after
 * any number of matches, which column a field read at a past revision: the `was` of the first move after that
 * revision, or the column it reads now when there is none; and when a field last moved, so a decision made before
 * that is not applied (Benjamin, 2026-11-20: "Server refuses, says so", "Refuse if it changes the row").
 *
 * @example
 * // Unit cost read column 5 ("Cost") until revision 12, when a person matched it to column 7 ("Price").
 * { field: "unitCost", at: 12, was: 5, column: 7 }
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
  }).annotate({
    identifier: "ColumnMove",
    description: "A field that began to read another column at a match, and the column it read before"
  })
) {}
/** `ColumnMove` on the wire. */
export declare namespace ColumnMove {
  export interface Encoded {
    readonly field: Field.Encoded
    readonly at: number
    readonly was: number | null
    readonly column: number | null
    readonly knownFrom?: number
  }
}
