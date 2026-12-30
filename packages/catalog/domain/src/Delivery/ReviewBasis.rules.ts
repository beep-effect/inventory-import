/**
 * What a press on the review must name so the import can tell whether it still reads as the person saw it. A press
 * made on a screen and a choice sent later from a device take it from the same read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"

import type { ImportReviewRead } from "../Draft/values/ImportReviewRead.value.ts"
import * as ReviewFold from "../Review/ReviewFold.rules.ts"
import type * as DecideRow from "../Review/commands/DecideRow.command.ts"
import { $I } from "../internal/identity.ts"
import { Change } from "../values/Change.value.ts"

/** What the review holds for one row, a row nobody touched included. */
class RowMarks extends S.Opaque<RowMarks, { readonly brand: unique symbol }>()(
  S.Struct({
    decidedAt: Change.pipe(
      S.withConstructorDefault(Effect.succeed(0)),
      S.annotateKey({ description: "The change that recorded the row's own decision; 0 when it has none" })
    ),
    undoneAt: Change.pipe(
      S.withConstructorDefault(Effect.succeed(0)),
      S.annotateKey({ description: "The change at which the row was last undone; 0 when it never was" })
    )
  }).pipe($I.annotate("RowMarks", { description: "The changes at which one row was last decided and last undone" }))
) {}

const marksOf = (input: { readonly read: ImportReviewRead; readonly row: string }): RowMarks => {
  const { read, row } = input
  const decidedAt = O.map(R.get(read.own, row), ({ change }) => change)
  return RowMarks.make(R.getSomes({ decidedAt, undoneAt: R.get(read.undone, row) }))
}

/**
 * The column matching the review was read on: its last one, or 0 before any was made.
 *
 * @category getters
 */
export const matchingOf = (read: ImportReviewRead): number => A.reduce(read.columnsAt, 0, (_, { matching }) => matching)

/**
 * The change at which a row was last undone, or 0 when it never was.
 *
 * @category getters
 */
export const undoneAt: {
  /**
   * Data-last. Reading a row with no recorded undo.
   *
   * **Example** (Reading a row with no recorded undo)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import { undoneAt } from "@inventory/catalog-domain/Delivery/ReviewBasis.rules"
   * import * as O from "effect/Option"
   * import { Catalog } from "@inventory/catalog-domain/Catalog.model"
   *
   * const [review] = Catalog.queries
   * const schema = O.getOrThrow(O.fromUndefinedOr(review.definition.success))
   * const read = Effect.runSync(S.decodeEffect(schema)({
   *   place: { change: 4, standing: "Open" }, press: { seen: 4, shown: "" }, decisions: [], own: {}, namesByChange: {},
   *   undone: { "row-2": 3 }, lastGroup: 4, opening: 0,
   *   groups: [{ step: "hold", change: 4, madeOn: 0, by: "Dana", parts: [{ rows: ["row-2"], patch: { kind: "LeaveOut" } }] }],
   *   takenBack: [], columnsAt: [], fileName: "rows.csv", choices: [], mapping: [], unusedColumns: [],
   *   progress: { needsAtStart: 0, needs: 0, decision: 0, cannot: 0, ready: 0, fixedRows: 0, fixedCells: 0, rows: 1 },
   *   storedItems: [], itemsAfter: null, takenKeys: [], createdIds: [], suggestions: []
   * }))
   *
   * undoneAt("row-3")(read) // => 0
   * ```
   */
  (row: string): (read: ImportReviewRead) => number
  /**
   * Data-first. Reading the change number of a row undo.
   *
   * **Example** (Reading the change number of a row undo)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import { undoneAt } from "@inventory/catalog-domain/Delivery/ReviewBasis.rules"
   * import * as O from "effect/Option"
   * import { Catalog } from "@inventory/catalog-domain/Catalog.model"
   *
   * const [review] = Catalog.queries
   * const schema = O.getOrThrow(O.fromUndefinedOr(review.definition.success))
   * const read = Effect.runSync(S.decodeEffect(schema)({
   *   place: { change: 4, standing: "Open" }, press: { seen: 4, shown: "" }, decisions: [], own: {}, namesByChange: {},
   *   undone: { "row-2": 3 }, lastGroup: 4, opening: 0,
   *   groups: [{ step: "hold", change: 4, madeOn: 0, by: "Dana", parts: [{ rows: ["row-2"], patch: { kind: "LeaveOut" } }] }],
   *   takenBack: [], columnsAt: [], fileName: "rows.csv", choices: [], mapping: [], unusedColumns: [],
   *   progress: { needsAtStart: 0, needs: 0, decision: 0, cannot: 0, ready: 0, fixedRows: 0, fixedCells: 0, rows: 1 },
   *   storedItems: [], itemsAfter: null, takenKeys: [], createdIds: [], suggestions: []
   * }))
   *
   * undoneAt(read, "row-2") // => 3
   * ```
   */
  (read: ImportReviewRead, row: string): number
} = dual(2, (read: ImportReviewRead, row: string): number => marksOf({ read, row }).undoneAt)

/**
 * Whether a group decided after a change holds the row in one of its parts.
 *
 * @category predicates
 */
export const coveredAfter: {
  /**
   * Data-last. Ignoring a group already visible at the recorded change.
   *
   * **Example** (Ignoring a group already visible at the recorded change)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import { coveredAfter } from "@inventory/catalog-domain/Delivery/ReviewBasis.rules"
   * import * as O from "effect/Option"
   * import { Catalog } from "@inventory/catalog-domain/Catalog.model"
   *
   * const [review] = Catalog.queries
   * const schema = O.getOrThrow(O.fromUndefinedOr(review.definition.success))
   * const read = Effect.runSync(S.decodeEffect(schema)({
   *   place: { change: 4, standing: "Open" }, press: { seen: 4, shown: "" }, decisions: [], own: {}, namesByChange: {},
   *   undone: { "row-2": 3 }, lastGroup: 4, opening: 0,
   *   groups: [{ step: "hold", change: 4, madeOn: 0, by: "Dana", parts: [{ rows: ["row-2"], patch: { kind: "LeaveOut" } }] }],
   *   takenBack: [], columnsAt: [], fileName: "rows.csv", choices: [], mapping: [], unusedColumns: [],
   *   progress: { needsAtStart: 0, needs: 0, decision: 0, cannot: 0, ready: 0, fixedRows: 0, fixedCells: 0, rows: 1 },
   *   storedItems: [], itemsAfter: null, takenKeys: [], createdIds: [], suggestions: []
   * }))
   *
   * coveredAfter("row-2", 4)(read) // => false
   * ```
   */
  (row: string, change: number): (read: ImportReviewRead) => boolean
  /**
   * Data-first. Recognizing a group decision newer than the row change.
   *
   * **Example** (Recognizing a group decision newer than the row change)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import { coveredAfter } from "@inventory/catalog-domain/Delivery/ReviewBasis.rules"
   * import * as O from "effect/Option"
   * import { Catalog } from "@inventory/catalog-domain/Catalog.model"
   *
   * const [review] = Catalog.queries
   * const schema = O.getOrThrow(O.fromUndefinedOr(review.definition.success))
   * const read = Effect.runSync(S.decodeEffect(schema)({
   *   place: { change: 4, standing: "Open" }, press: { seen: 4, shown: "" }, decisions: [], own: {}, namesByChange: {},
   *   undone: { "row-2": 3 }, lastGroup: 4, opening: 0,
   *   groups: [{ step: "hold", change: 4, madeOn: 0, by: "Dana", parts: [{ rows: ["row-2"], patch: { kind: "LeaveOut" } }] }],
   *   takenBack: [], columnsAt: [], fileName: "rows.csv", choices: [], mapping: [], unusedColumns: [],
   *   progress: { needsAtStart: 0, needs: 0, decision: 0, cannot: 0, ready: 0, fixedRows: 0, fixedCells: 0, rows: 1 },
   *   storedItems: [], itemsAfter: null, takenKeys: [], createdIds: [], suggestions: []
   * }))
   *
   * coveredAfter(read, "row-2", 3) // => true
   * ```
   */
  (read: ImportReviewRead, row: string, change: number): boolean
} = dual(3, (read: ImportReviewRead, row: string, change: number): boolean =>
  A.some(read.groups, (group) => group.change > change && A.some(group.parts, (part) => A.contains(part.rows, row)))
)

/**
 * What a decision on one row names of the review it was made on.
 *
 * **Details**
 *
 * A decision that leaves the row as the groups over it already read says so, for the import records nothing then.
 *
 * @category converting
 */
export const rowBasis = (input: {
  readonly read: ImportReviewRead
  readonly row: string
  readonly decision: RowDecision
}): Pick<DecideRow.Command, "opening" | "madeOn" | "sawGroup" | "saw" | "sawUndone" | "covered" | "asItReads"> => {
  const { read, row } = input
  const own = R.get(read.own, row)
  const instances = ReviewFold.Instances.make({
    own: R.getSomes(
      R.singleton(
        row,
        O.map(own, ({ change, decision }) => ReviewFold.Own.make({ change, decision }))
      )
    ),
    groups: A.map(read.groups, ({ change, parts }) => ReviewFold.GroupUnit.make({ change, parts, undoneAt: 0 }))
  })
  const covered = ReviewFold.coveredIn(instances, row)
  const asItReads = O.exists(ReviewFold.foldRow(instances, row), (shown) =>
    RowDecision.equivalence(shown, input.decision)
  )
  const marks = marksOf({ read, row })
  return {
    opening: read.opening,
    madeOn: matchingOf(read),
    sawGroup: read.lastGroup,
    saw: marks.decidedAt,
    sawUndone: marks.undoneAt,
    covered,
    asItReads: covered && asItReads
  }
}
