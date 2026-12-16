/**
 * Translate the region's press to the catalog model's command, holding what the person had read at that press.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import * as ReviewFold from "@inventory/catalog-domain/Review/ReviewFold.rules"
import * as DecideGroup from "@inventory/catalog-domain/Review/commands/DecideGroup.command"
import * as DecideRow from "@inventory/catalog-domain/Review/commands/DecideRow.command"
import { ActionNoticeText } from "@inventory/catalog-domain/Review/values/ActionNotice.value"
import { GroupPatches } from "@inventory/catalog-domain/Review/values/GroupPatches.value"
import { GroupRows } from "@inventory/catalog-domain/Review/values/GroupRows.value"
import { Patch as ModelPatch } from "@inventory/catalog-domain/Review/values/Patch.value"
import { FlagsText } from "@inventory/catalog-domain/values/FlagsText.value"
import type { RequestId } from "@inventory/kernel/Ids"
import { Act } from "@inventory/review/Draft/values/Act.value"
import { Patch } from "@inventory/review/Draft/values/Patch.value"

import { storedChoice } from "../Review/ImportReview.data.ts"
import { toServerDecision } from "../Review/ImportReview.rules.ts"
import { isStoredAnswer } from "../Review/values/StoredAnswer.value.ts"
import { QueuedReviewAct } from "./values/QueuedReviewAct.value.ts"

// The review's patch in the catalog model's words, field for field: the catalog's patch kinds are its own until its kit
// is renamed. Only a stored item's answer becomes a patch of its own.
const modelPatch = (patch: Patch): ModelPatch =>
  Patch.match(patch, {
    Accept: ({ column, lift }): ModelPatch => ({ kind: "Accept", column, lift }),
    Edit: ({ column, value }): ModelPatch =>
      column === storedChoice && isStoredAnswer(value)
        ? ModelPatch.cases.Stored.make({ kind: "Stored", choice: value })
        : { kind: "Edit", column, value },
    LeaveOut: (): ModelPatch => ({ kind: "LeaveOut" }),
    Keep: (): ModelPatch => ({ kind: "Keep" }),
    PutBack: (): ModelPatch => ({ kind: "PutBack" }),
    Revert: ({ column }): ModelPatch => ({ kind: "Revert", column })
  })

/**
 * A press and the exact model place and row the screen had received when the person made it.
 *
 * @category programs
 */
export const queueReviewPress = (input: {
  readonly press: Act
  readonly importId: ImportId
  readonly commandId: RequestId
  readonly opening: number
  readonly madeOn: number
  readonly seen: number
  readonly sawGroup: number
  readonly saw: number
  readonly sawUndone: number
  readonly covered: boolean
  readonly asItReads: boolean
}): Effect.Effect<QueuedReviewAct, S.SchemaError> =>
  Act.match(input.press, {
    Row: Effect.fn("ReviewPress.row")(function* ({
      step,
      row,
      label,
      notice,
      decision
    }): Effect.fn.Return<QueuedReviewAct, S.SchemaError> {
      const rowId = yield* RowId.decodeEffect(row)
      const flags = yield* FlagsText.encodeEffect(toServerDecision(decision))
      const noticeText = yield* notice.pipe(O.map(ActionNoticeText.decodeEffect), Effect.transposeOption)
      const command = yield* DecideRow.Command.makeEffect({
        importId: input.importId,
        row: rowId,
        step,
        label,
        ...R.getSomes({ notice: noticeText }),
        opening: input.opening,
        madeOn: input.madeOn,
        sawGroup: input.sawGroup,
        saw: input.saw,
        sawUndone: input.sawUndone,
        covered: input.covered,
        asItReads: input.asItReads,
        flags
      }).pipe(Effect.mapError((issue) => new S.SchemaError(issue)))
      return QueuedReviewAct.make({ commandId: input.commandId, command })
    }),
    Group: Effect.fn("ReviewPress.group")(function* ({
      step,
      label,
      notice,
      parts,
      count
    }): Effect.fn.Return<QueuedReviewAct, S.SchemaError> {
      const patch = yield* GroupPatches.encodeEffect(A.map(parts, ({ patch }) => modelPatch(patch)))
      const rows = yield* GroupRows.encodeEffect(A.map(parts, ({ rows }) => rows))
      const noticeText = yield* notice.pipe(O.map(ActionNoticeText.decodeEffect), Effect.transposeOption)
      const command = yield* DecideGroup.Command.makeEffect({
        importId: input.importId,
        step,
        label,
        ...R.getSomes({ notice: noticeText }),
        opening: input.opening,
        madeOn: input.madeOn,
        seen: input.seen,
        patch,
        rows,
        count
      }).pipe(Effect.mapError((issue) => new S.SchemaError(issue)))
      return QueuedReviewAct.make({ commandId: input.commandId, command })
    })
  })

/**
 * The review as the model returned it to this member.
 *
 * @category models
 */
export type ReviewRead = Effect.Success<
  ReturnType<Context.Service.Shape<typeof CatalogMemberApi.Client>["ImportReview"]>
>

/**
 * The column matching the review was read on: its last one, or 0 before any was made.
 *
 * @category getters
 */
export const matchingOf = (read: ReviewRead): number =>
  O.match(A.last(read.columnsAt), { onNone: () => 0, onSome: ({ matching }) => matching })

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
   * import { undoneAt } from "@inventory/catalog-web/Draft/ReviewPressAct.rules"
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
   *   storedItems: [], createdIds: [], suggestions: []
   * }))
   *
   * undoneAt("row-3")(read) // => 0
   * ```
   */
  (row: string): (read: ReviewRead) => number
  /**
   * Data-first. Reading the change number of a row undo.
   *
   * **Example** (Reading the change number of a row undo)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import { undoneAt } from "@inventory/catalog-web/Draft/ReviewPressAct.rules"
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
   *   storedItems: [], createdIds: [], suggestions: []
   * }))
   *
   * undoneAt(read, "row-2") // => 3
   * ```
   */
  (read: ReviewRead, row: string): number
} = dual(2, (read: ReviewRead, row: string): number =>
  O.match(R.get(read.undone, row), { onNone: () => 0, onSome: (change) => change })
)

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
   * import { coveredAfter } from "@inventory/catalog-web/Draft/ReviewPressAct.rules"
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
   *   storedItems: [], createdIds: [], suggestions: []
   * }))
   *
   * coveredAfter("row-2", 4)(read) // => false
   * ```
   */
  (row: string, change: number): (read: ReviewRead) => boolean
  /**
   * Data-first. Recognizing a group decision newer than the row change.
   *
   * **Example** (Recognizing a group decision newer than the row change)
   *
   * ```ts
   * import * as Effect from "effect/Effect"
   * import * as S from "effect/Schema"
   * import { coveredAfter } from "@inventory/catalog-web/Draft/ReviewPressAct.rules"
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
   *   storedItems: [], createdIds: [], suggestions: []
   * }))
   *
   * coveredAfter(read, "row-2", 3) // => true
   * ```
   */
  (read: ReviewRead, row: string, change: number): boolean
} = dual(3, (read: ReviewRead, row: string, change: number): boolean =>
  A.some(read.groups, (group) => group.change > change && A.some(group.parts, (part) => A.contains(part.rows, row)))
)

/**
 * Capture what the Review snapshot showed when the member pressed.
 *
 * @category constructors
 */
export const queuePressOnReview = (input: {
  readonly importId: ImportId
  readonly commandId: RequestId
  readonly read: ReviewRead
  readonly press: Act
}): Effect.Effect<QueuedReviewAct, S.SchemaError> => {
  const { read, press } = input
  const at = {
    ...input,
    opening: read.opening,
    madeOn: matchingOf(read),
    sawGroup: read.lastGroup,
    seen: read.place.change,
    saw: 0,
    sawUndone: 0,
    covered: false,
    asItReads: false
  }
  return Act.match(press, {
    Group: () => queueReviewPress(at),
    Row: ({ row, decision }) => {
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
      const shown = O.match(ReviewFold.foldRow(instances, row), {
        onNone: () => RowDecision.empty,
        onSome: (value) => value
      })
      return queueReviewPress({
        ...at,
        saw: O.match(own, { onNone: () => 0, onSome: ({ change }) => change }),
        sawUndone: undoneAt(read, row),
        covered,
        asItReads: covered && RowDecision.equivalence(shown, toServerDecision(decision))
      })
    }
  })
}
