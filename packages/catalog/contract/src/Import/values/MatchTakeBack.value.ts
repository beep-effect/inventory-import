/**
 * Decisions a match took back from what was stored, of one kind on one re-matched field, with the rows. The one
 * thing not to break: `count` is every row, `rows` names at most `takenBackRowsNamed` of them.
 *
 * **Details**
 *
 * decision: 2026-11-21-show-match-take-backs-until-dismissed
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { absentAsNone } from "@beep/schema/Wire"

import { personName } from "../../internal/described.ts"
import { $I } from "../../internal/identity.ts"
import { Field } from "../../values/Field.value.ts"
import { RowId } from "../../values/RowId.id.ts"
import { TakenBackKind } from "./TakenBackKind.value.ts"

/**
 * How many rows of one match's take-backs are named by row; the rest are counted.
 *
 * @category constants
 */
export const takenBackRowsNamed = 200

type TakeBackParts = {
  readonly count: number
  readonly rows: ReadonlyArray<string>
  readonly saved: O.Option<R.ReadonlyRecord<string, number>>
}

/**
 * True when each row is named once, no more rows are named than were taken back, and `saved` speaks only of rows named:
 * a row named twice, or a saved decision for a row not named, would let a match write across a decision nobody named.
 */
const namesItsRowsOnce = S.makeFilter(
  (entry: TakeBackParts) =>
    A.dedupe(entry.rows).length === entry.rows.length &&
    entry.rows.length <= entry.count &&
    O.match(entry.saved, {
      onNone: () => true,
      onSome: (saved) => R.every(saved, (_, rowId) => A.contains(entry.rows, rowId))
    }),
  {
    title: "Each row named once",
    description: "Each row is named once, no more than `count`, and `saved` speaks only of rows named",
    expected: "rows each named once, no more than the count, with saved decisions only for rows named"
  }
)

/**
 * Decisions of one kind a match of one field took back from what was stored, with the rows
 *
 * **Details**
 *
 * Decisions a match took back from what was stored, of one kind on one re-matched field. Every screen of the import names them from its picture, the matcher's
 * included, until the person dismisses them: a decision already saved is the usual case, and the match rewrites it
 * where nobody's save or confirm would say so. `rows` names up to `takenBackRowsNamed` of them; `count` is all.
 * `saved` says, for each row named, which stored decision the part was taken from (the revision it was saved at): a
 * row that waited over a decision is written across this match only when the decision the match took from is one the
 * sender named, never a colleague's made since that happens to read the same.
 *
 * @see {@link MatchTakeBack.Encoded} for fields such as `revision` and `by`
 * @category models
 */
export class MatchTakeBack extends S.Opaque<MatchTakeBack, { readonly brand: unique symbol }>()(
  S.Struct({
    revision: S.Int.check(S.isGreaterThanOrEqualTo(0)).annotateKey({
      description: "The import's change the match made: a screen that read an earlier one has not been told"
    }),
    by: personName("Who matched the column"),
    field: Field.annotateKey({ description: "The field that reads another column, or none, since this match" }),
    matched: Field.pipe(
      absentAsNone({
        description:
          "The field the person matched by hand: another than `field` when that one lost its column to it. Left out on an entry stored before this was kept"
      })
    ),
    reads: S.Boolean.pipe(
      absentAsNone({
        description:
          "Whether `field` reads a column since this match; false when it was cleared, or lost its only one. Left out on an entry stored before this was kept"
      })
    ),
    kind: TakenBackKind.annotateKey({
      description: "What was taken back: accepts, Replaces or Keep-stored, keeps of one of two, undone fixes"
    }),
    count: S.Int.check(S.isGreaterThanOrEqualTo(1)).annotateKey({ description: "How many rows had one taken back" }),
    rows: S.Array(RowId)
      .check(S.isMaxLength(takenBackRowsNamed))
      .annotateKey({ description: "The first rows, in the file's order; `count` says how many there are in all" }),
    saved: S.Record(RowId, S.Int.check(S.isGreaterThanOrEqualTo(0)))
      .check(S.isMaxProperties(takenBackRowsNamed))
      .pipe(
        absentAsNone({
          description:
            "For each row in `rows`, the import's change at which the stored decision the match took the part from was saved: which decision it was, since a match never changes it and every save of another decision does. Left out on an entry stored before this was kept: such an entry cannot say whose decision it took from"
        })
      )
  }).pipe(
    $I.annotate("MatchTakeBack", {
      description: "Decisions of one kind a match of one field took back from what was stored, with the rows"
    })
  )
) {
  /**
   * An entry as a match writes it: each row named once, no more than `count`, and `saved` only for rows named. Checked
   * where an entry is made, not where one is read, so a draft stored before still opens.
   *
   * **Details**
   *
   * decision: 2026-12-01-stored-import-records-new-writes-checked-old-read-leniently
   */
  static readonly toWrite = MatchTakeBack.check(namesItsRowsOnce)

  static readonly decodeEffect = S.decodeEffect(this)
}
export declare namespace MatchTakeBack {
  /**
   * `MatchTakeBack` on the wire.
   *
   * @see {@link MatchTakeBack} for the schema that checks fields such as `revision` and `by`
   * @category models
   */
  export interface Encoded {
    readonly revision: number
    readonly by: string
    readonly field: Field.Encoded
    readonly matched?: Field.Encoded
    readonly reads?: boolean
    readonly kind: TakenBackKind.Encoded
    readonly count: number
    readonly rows: ReadonlyArray<string>
    readonly saved?: { readonly [rowId: string]: number }
  }
}
