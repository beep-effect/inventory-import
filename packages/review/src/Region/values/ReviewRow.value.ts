/**
 * `ReviewRow`, as `ReviewRegion.schema.ts` first wrote it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { RowKey } from "../../Draft/values/RowKey.value.ts"
import { $I } from "../../internal/identity.ts"
import { Cells } from "./Cells.value.ts"
import { Fix } from "./Fix.value.ts"
import { Problem } from "./Problem.value.ts"
import { RowStanding } from "./RowStanding.value.ts"

const openStanding: RowStanding = { kind: "Open" }

/**
 * One row of the file as the review shows it
 *
 * **Details**
 *
 * One row of the file as the review shows it: its cells, the fixes the rules made, and why it needs the person.
 *
 * @see {@link ReviewRow.Encoded} for fields such as `id` and `line`
 * @category models
 */
export class ReviewRow extends S.Opaque<ReviewRow, { readonly brand: unique symbol }>()(
  S.Struct({
    id: RowKey.pipe(S.annotateKey({ description: "The row's id: what decisions and rivals name it by" })),
    line: S.Int.pipe(
      S.annotateKey({
        description:
          "The line in the file, as the person would count it. Several rows share one when a line holds several " +
          "records."
      })
    ),
    label: S.String.pipe(
      S.annotateKey({
        description:
          "How the region's sentences name this row when its line alone does not tell it from the others on that " +
          'line ("8 · Feb": "Leave row 8 · Feb out", "Keep row 8 · Feb"). Without it they say the line. The Row ' +
          "column keeps the line, so it still matches the file."
      }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    decidedBy: S.String.pipe(
      S.annotateKey({ description: "The recorded display name of the person whose decision the row holds" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    cells: Cells.pipe(
      S.annotateKey({ description: "The file's text by column id, formatted the way it should read." })
    ),
    applied: S.Array(Fix).pipe(
      S.annotateKey({
        description: "Lossless fixes the rules already made. Shown with a check; the person can undo a group of them."
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed([])),
      S.withConstructorDefault(Effect.succeed([]))
    ),
    standing: RowStanding.pipe(
      S.annotateKey({
        description:
          "What the caller says of the row: nothing wrong (ready), a problem, left out by its rule, or already " +
          'stored. A stored row shows under All with its tag (`words.stored`, "Already there"), counts apart from ' +
          'Needs you, Ready and Left out, and offers no answer, not even "Leave out".'
      }),
      S.withDecodingDefaultTypeKey(Effect.succeed(openStanding)),
      S.withConstructorDefault(Effect.succeed(openStanding))
    )
  }).pipe($I.annotate("ReviewRow", { description: "One row of the file as the review shows it" }))
) {
  /** The supplied row label, or the decimal line number. */
  static readonly nameOf = (row: Pick<ReviewRow, "line" | "label">): string =>
    O.match(row.label, { onNone: () => String(row.line), onSome: (label) => label })

  /** The problem the caller handed in with the row: the one it needs the person for, or what a left-out row offers. */
  static readonly problemOf = (row: ReviewRow): O.Option<Problem> =>
    RowStanding.match(row.standing, {
      Open: () => O.none(),
      Problem: (standing) => O.some(standing.problem),
      LeftOut: (standing) => standing.problem,
      Stored: () => O.none()
    })

  /** The caller's sentence for a row its rule leaves out. */
  static readonly leftOutOf = (row: ReviewRow): O.Option<string> =>
    RowStanding.matchOrElse(row.standing, { LeftOut: (standing) => O.some(standing.reason) }, () => O.none())

  /** True when the row's record is already stored. */
  static readonly isStored = (row: ReviewRow): boolean => RowStanding.guards.Stored(row.standing)

  /** The standing of a row with this problem, or of an open row with none; the caller says nothing of its tone. */
  static readonly standingOf = (problem: O.Option<Problem>): RowStanding =>
    O.match(problem, {
      onNone: () => openStanding,
      onSome: (problem): RowStanding => ({ kind: "Problem", problem, blocked: O.none() })
    })

  /** The row with its problem replaced: an open row when there is none. */
  static readonly withProblem: {
    /**
     * Data-last. Reopening a row after its issue is resolved.
     *
     * **Example** (Reopening a row after its issue is resolved)
     *
     * ```ts
     * import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
     * import { Problem } from "@inventory/review/Region/values/Problem.value"
     * import * as O from "effect/Option"
     *
     * const row = ReviewRow.make({ id: "row-4", line: 4, cells: { sku: "Q-12" } })
     * const issue = Problem.make({ kind: "duplicate" })
     *
     * const flagged = ReviewRow.withProblem(row, O.some(issue))
     * ReviewRow.withProblem(O.none())(flagged).standing.kind // => "Open"
     * ```
     */
    (problem: O.Option<Problem>): <Row extends ReviewRow>(row: Row) => Row
    /**
     * Data-first. Flagging an open row for review.
     *
     * **Example** (Flagging an open row for review)
     *
     * ```ts
     * import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
     * import { Problem } from "@inventory/review/Region/values/Problem.value"
     * import * as O from "effect/Option"
     *
     * const row = ReviewRow.make({ id: "row-4", line: 4, cells: { sku: "Q-12" } })
     * const issue = Problem.make({ kind: "duplicate" })
     *
     * ReviewRow.withProblem(row, O.some(issue)).standing.kind // => "Problem"
     * ```
     */
    <Row extends ReviewRow>(row: Row, problem: O.Option<Problem>): Row
  } = dual(2, <Row extends ReviewRow>(row: Row, problem: O.Option<Problem>): Row =>
    Object.assign({}, row, { standing: ReviewRow.standingOf(problem) })
  )
}
export declare namespace ReviewRow {
  /**
   * `ReviewRow` as it is encoded.
   *
   * @see {@link ReviewRow} for the schema that checks fields such as `id` and `line`
   * @category models
   */
  export interface Encoded {
    readonly id: RowKey.Encoded
    readonly line: number
    readonly label?: string
    readonly decidedBy?: string
    readonly cells: { readonly [column: string]: string }
    readonly applied?: ReadonlyArray<Fix.Encoded>
    readonly standing?: RowStanding.Encoded
  }
}
