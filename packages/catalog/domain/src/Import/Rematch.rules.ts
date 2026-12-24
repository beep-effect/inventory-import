/**
 * Which decisions a re-match of a column takes back. The model's reader is `outOfForce`: from the columns at each
 * matching (`columnsAtOf`, folded from the import's events) and every decision with the matching it was made on, the
 * parts each match put out of force and what each row then reads as. The screen and the projection that writes the
 * decisions both call it; it asks `review` whether a comparison changed, and judges no row itself.
 *
 * **Details**
 *
 * The rest reads the draft's revisions and stored moves, for the D1 store's one optimistic write and the in-memory
 * twin's copy of it (the match, the save and the confirm judge every decision by these functions, so a decision a
 * match dropped is never applied by a save or a confirm that was on its way, and the two stores agree), and the tries
 * that write is worked out again across. The handler, both stores and the app's slow tests read them; they go with
 * that write. The two readers share `judgeRow` and one judgement of a comparison (`changedComparisons`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual, identity } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { MatchTakeBack, takenBackRowsNamed } from "@inventory/catalog-contract/Import/values/MatchTakeBack.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowPlace, hasKeep } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
import { StoredChoice } from "@inventory/catalog-contract/Import/values/StoredChoice.value"
import { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { matchColumns } from "../Review/Mapping.rules.ts"
import type { ItemsOfRow } from "../Review/Review.rules.ts"
import { StoredDifference } from "../Review/Review.rules.ts"
import { carryDecisions, readsAsItem, review, ruleFixes } from "../Review/Review.rules.ts"
import { applyPatch } from "../Review/ReviewFold.rules.ts"
import { Patch as GroupPatch } from "../Review/values/Patch.value.ts"
import { $I } from "../internal/identity.ts"
import { ImportEvent } from "./events/ImportEvent.union.ts"
import type { ColumnsAt } from "./values/ColumnsAt.value.ts"
import { MatchingColumns } from "./values/ColumnsAt.value.ts"
import type { GroupMade, OwnMade } from "./values/DecisionsMade.value.ts"
import { DecisionsMade } from "./values/DecisionsMade.value.ts"
import { ColumnsText, columnRead } from "./values/FieldColumns.value.ts"
import { ItemsAsRead, noItemsRead } from "./values/ItemsAsRead.value.ts"
import { OutOfForce } from "./values/OutOfForce.value.ts"
import { TakenBack } from "./values/TakenBack.value.ts"

/**
 * The column each field reads under these choices, by a person's choice or else by its heading; none for none. Only
 * the headings are read, so a file of 50,000 rows costs what a file of one does.
 *
 * **Example** (Read a column by its recognized heading)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
 * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
 * import { columnsOf } from "@inventory/catalog-domain/Import/Rematch.rules"
 *
 * const head = StagedHead.make({
 *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
 *   columns: [
 *     StagedColumn.make({ index: 0, letter: "A", label: "unit_cost" }),
 *     StagedColumn.make({ index: 1, letter: "B", label: "List price" })
 *   ]
 * })
 * columnsOf({ head, choices: [] })("unitCost") // => O.some(0)
 * ```
 *
 * @category getters
 */
export const columnsOf = (input: {
  readonly head: StagedHead
  readonly choices: ReadonlyArray<MappingChoice>
}): ((field: Field) => O.Option<number>) => {
  const mapping = matchColumns({
    table: StagedTable.make(Struct.assign(input.head, { rows: [] })),
    choices: input.choices
  })
  return (field) =>
    A.findFirst(mapping, (match) => match.field === field).pipe(
      O.flatMap(matchedColumn),
      O.map((column) => column.index)
    )
}

/**
 * Whether two fields' columns, or two readings of one, are the same: the same column, or both none.
 *
 * @category predicates
 */
export const sameColumn: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Choose the later argument first)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { sameColumn } from "@inventory/catalog-domain/Import/Rematch.rules"
   *
   * sameColumn(O.none())(O.none())
   * // => true
   * ```
   */
  (that: O.Option<number>): (self: O.Option<number>) => boolean
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Read the result from both arguments)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { sameColumn } from "@inventory/catalog-domain/Import/Rematch.rules"
   *
   * sameColumn(O.some(2), O.some(5))
   * // => false
   * ```
   */
  (self: O.Option<number>, that: O.Option<number>): boolean
} = dual(
  2,
  O.makeEquivalence((a: number, b: number) => a === b)
)

// The revision a field's choice was made on when the match kept no move for it (a draft matched before moves were
// kept): the column the field read before that revision is not known. None when it is.
const matchedUnkept =
  (input: { readonly choices: ReadonlyArray<MappingChoice>; readonly moves: ReadonlyArray<ColumnMove> }) =>
  (field: Field): O.Option<number> =>
    O.map(
      A.findFirst(
        input.choices,
        (choice) =>
          choice.field === field
          && choice.at > 0
          && !A.some(input.moves, (move) => move.field === field && move.at >= choice.at)
      ),
      (choice) => choice.at
    )

/**
 * What one match writes into the draft's moves: every field that reads another column after it than before, each
 * stamped with the revision the match moves the draft to. The field matched by hand is one of them only when its column
 * changed: a person picking the column it already reads moves nothing. A field read by its heading moves when a person
 * gives its column to another field. `kept` is the draft's moves before this match: a field matched before moves were
 * kept says from which revision its `was` is known.
 *
 * **Example** (Giving Unit cost’s column to Quantity)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
 * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
 * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
 * import { movesOfMatch } from "@inventory/catalog-domain/Import/Rematch.rules"
 *
 * const head = StagedHead.make({
 *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
 *   columns: [
 *     StagedColumn.make({ index: 0, letter: "A", label: "unit_cost" }),
 *     StagedColumn.make({ index: 1, letter: "B", label: "quantity_on_hand" })
 *   ]
 * })
 * const choice = MappingChoice.make({ field: "quantityOnHand", column: O.some(0), by: "Person", at: 13 })
 * const moves = movesOfMatch({ head, before: [], after: [choice], kept: [], at: 13 })
 *
 * A.map(moves, ({ field, at, was, column, knownFrom }) =>
 *   [field, at, O.getOrNull(was), O.getOrNull(column), O.getOrNull(knownFrom)]
 * )
 * // => [["unitCost", 13, 0, null, null], ["quantityOnHand", 13, 1, 0, null]]
 * ```
 *
 * @category getters
 */
export const movesOfMatch = (input: {
  readonly head: StagedHead
  readonly before: ReadonlyArray<MappingChoice>
  readonly after: ReadonlyArray<MappingChoice>
  readonly kept: ReadonlyArray<ColumnMove>
  readonly at: number
}): ReadonlyArray<ColumnMove> => {
  const was = columnsOf({ head: input.head, choices: input.before })
  const now = columnsOf({ head: input.head, choices: input.after })
  const unkept = matchedUnkept({ choices: input.before, moves: input.kept })
  return A.map(
    A.filter(fields, (field) => !sameColumn(was(field), now(field))),
    (field): ColumnMove =>
      // Checked as a move is written (`toWrite`): it moves its field, known from before it.
      ColumnMove.make(
        ColumnMove.toWrite.make({ field, at: input.at, was: was(field), column: now(field), knownFrom: unkept(field) })
      )
  )
}

/**
 * Revision 0: the import as it was staged, before anybody acted on it.
 *
 * @category constants
 */
export const stagedRevision = 0

/**
 * The revision a row was decided on, as a save or a confirm names it in `madeOn`. A row it leaves out counts as made
 * on revision 0, the import as staged: `SaveRequest.madeOn` says so to every client.
 *
 * **Example** (Use staging when a row has no recorded revision)
 *
 * ```ts
 * import { madeOnOf } from "@inventory/catalog-domain/Import/Rematch.rules"
 *
 * madeOnOf({ "row-12": 7 }, "row-12") // => 7
 * madeOnOf({ "row-12": 7 }, "row-3") // => 0
 * ```
 *
 * @category getters
 */
export const madeOnOf: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Read when a row was decided)
   *
   * ```ts
   * import { madeOnOf } from "@inventory/catalog-domain/Import/Rematch.rules"
   *
   * madeOnOf("row-12")({ "row-12": 7 })
   * // => 7
   * ```
   */
  (rowId: string): (madeOn: R.ReadonlyRecord<string, number>) => number
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Read when a row was decided)
   *
   * ```ts
   * import { madeOnOf } from "@inventory/catalog-domain/Import/Rematch.rules"
   *
   * madeOnOf({ "row-12": 7 }, "row-12")
   * // => 7
   * ```
   */
  (madeOn: R.ReadonlyRecord<string, number>, rowId: string): number
} = dual(2, (madeOn: R.ReadonlyRecord<string, number>, rowId: string): number =>
  O.match(R.get(madeOn, rowId), { onNone: () => stagedRevision, onSome: identity })
)

/**
 * The revision a stored decision was saved at, from what the store keeps (`savedAt`). A decision stored before that was
 * kept reads as saved at revision 0, the import as staged: before any save. This is what the code did, and is listed in
 * the goal's "Defaults nobody decided".
 *
 * @category getters
 */
export const savedAtOf: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Default to the staged revision without a save)
   *
   * ```ts
   * import { savedAtOf } from "@inventory/catalog-domain/Import/Rematch.rules"
   *
   * savedAtOf("row-12")({})
   * // => 0
   * ```
   */
  (rowId: string): (savedAt: R.ReadonlyRecord<string, number>) => number
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Default to the staged revision without a save)
   *
   * ```ts
   * import { savedAtOf } from "@inventory/catalog-domain/Import/Rematch.rules"
   *
   * savedAtOf({}, "row-12")
   * // => 0
   * ```
   */
  (savedAt: R.ReadonlyRecord<string, number>, rowId: string): number
} = dual(2, (savedAt: R.ReadonlyRecord<string, number>, rowId: string): number =>
  O.match(R.get(savedAt, rowId), { onNone: () => stagedRevision, onSome: identity })
)

/**
 * Whether a field began to read another column after revision `made`: by a choice stamped later, or by a later move
 * (the field matched by hand, or moved off its column by another field's match). A choice of the column the field read
 * already moves nothing and keeps the stamp it had (`planMatch`), so it is not one.
 *
 * @category predicates
 */
export const matchedAfter =
  (input: { readonly choices: ReadonlyArray<MappingChoice>; readonly moves: ReadonlyArray<ColumnMove> }) =>
  (made: number) =>
  (field: string): boolean =>
    A.some(input.choices, (choice) => choice.field === field && choice.at > made)
    || A.some(input.moves, (move) => move.field === field && move.at > made)

/**
 * The column a field read at a revision: none when it is not known, as `columnAt` reads it.
 *
 * @category models
 */
export type ColumnThen = {
  (made: number): (field: Field) => O.Option<O.Option<number>>
  (field: Field, made: number): O.Option<O.Option<number>>
}

/**
 * The column a field read at revision `made`: the `was` of the field's first move after it, or the column it reads now
 * when it has not moved since. None when a match after `made` kept no move for it (a draft matched before moves were
 * kept: its choice stands alone, or the first move after it says its `was` is known only from a later revision): that
 * column is not known, and a decision resting on it is taken back.
 *
 * **Details**
 *
 * Unit cost read 5, was matched to 7 at revision 12 and to 9 at 15: on revision 11 it read 5, on 13 it read 7.
 *
 * **Example** (Read the column before each later match)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"
 * import { columnAt } from "@inventory/catalog-domain/Import/Rematch.rules"
 *
 * const move = (at: number, was: number, column: number) => ColumnMove.make({
 *   field: "unitCost", at, was: O.some(was), column: O.some(column), knownFrom: O.none()
 * })
 * const then = columnAt({ choices: [], moves: [move(12, 5, 7), move(15, 7, 9)], now: () => O.some(9) })
 *
 * then("unitCost", 11) // => O.some(O.some(5))
 * then("unitCost", 13) // => O.some(O.some(7))
 * ```
 *
 * @category getters
 */
export const columnAt = (input: {
  readonly choices: ReadonlyArray<MappingChoice>
  readonly moves: ReadonlyArray<ColumnMove>
  readonly now: (field: Field) => O.Option<number>
}): ColumnThen =>
  dual(2, (field: Field, made: number): O.Option<O.Option<number>> => {
    const later = A.filter(input.moves, (move) => move.field === field && move.at > made)
    const first = A.reduce(later, O.none<ColumnMove>(), (found, move) =>
      O.isSome(found) && found.value.at <= move.at ? found : O.some(move)
    )
    if (O.isSome(first)) {
      return O.exists(first.value.knownFrom, (from) => made < from) ? O.none() : O.some(first.value.was)
    }
    return A.some(input.choices, (choice) => choice.field === field && choice.at > made)
      ? O.none()
      : O.some(input.now(field))
  })

/**
 * One question about a row comparison across a re-match.
 *
 * **Details**
 *
 * A Replace or a Keep-stored on a row whose comparison with its stored item may have changed because other fields than
 * the SKU (`fields`, in the item's order) were matched again since it was made. Each names the revision its column is
 * looked up on: the one the decision was made on, or one before it when the column the field read is not known.
 * `decided` tells one making of the decision from another: the revision a request names for the row (the same on every
 * try of it), or for a stored decision the revision it was saved at. `asMade` is the decision as the person made it;
 * `now` is the same decision with the parts the re-match takes back in any case (accepts and undone fixes of a field
 * matched again) already taken out: what the row reads as now.
 *
 * @see {@link ComparisonQuestion.Encoded} for fields such as `rowId` and `fields`
 * @category models
 */
export class ComparisonQuestion extends S.Opaque<ComparisonQuestion, { readonly brand: unique symbol }>()(
  S.Struct({
    rowId: S.String,
    fields: S.Array(S.Struct({ field: Field, made: S.Finite })),
    decided: S.Finite,
    asMade: RowDecision,
    now: RowDecision
  }).pipe(
    $I.annotate("ComparisonQuestion", {
      description: "One question about a row comparison across a re-match."
    })
  )
) {}
export declare namespace ComparisonQuestion {
  /**
   * The `ComparisonQuestion` shape as it is encoded.
   *
   * @see {@link ComparisonQuestion} for the schema that checks fields such as `rowId` and `fields`
   * @category models
   */
  export interface Encoded {
    readonly rowId: string
    readonly fields: ReadonlyArray<{ readonly field: Field.Encoded; readonly made: number }>
    readonly decided: number
    readonly asMade: RowDecision.Encoded
    readonly now: RowDecision.Encoded
  }
}

/**
 * A row whose comparison changed and the field that names it.
 *
 * **Details**
 *
 * A row whose comparison with its stored item a re-match changed, and the field it is named by.
 *
 * @see {@link ComparisonChanged.Encoded} for the `rowId` and `field` fields
 * @category models
 */
export class ComparisonChanged extends S.Opaque<ComparisonChanged, { readonly brand: unique symbol }>()(
  S.Struct({
    rowId: S.String,
    field: Field
  }).pipe(
    $I.annotate("ComparisonChanged", {
      description: "A row whose comparison changed and the field that names it."
    })
  )
) {}
export declare namespace ComparisonChanged {
  /**
   * The `ComparisonChanged` shape as it is encoded.
   *
   * @see {@link ComparisonChanged} for the schema that checks the `rowId` and `field` fields
   * @category models
   */
  export interface Encoded {
    readonly rowId: string
    readonly field: Field.Encoded
  }
}

const otherFields = A.filter(fields, (field) => field !== "sku")

/**
 * The field that takes back a row's choice about its stored item, if any: the SKU when it moved, else the first other
 * field that moved and changed the comparison. None when the row had no choice to take back.
 */
const storedByOf = (row: {
  readonly decision: RowDecision
  readonly skuMoved: boolean
  readonly stale: (field: string) => boolean
  readonly changed: (field: Field) => boolean
}): O.Option<Field> =>
  StoredChoice.guards.Undecided(row.decision.stored)
    ? O.none()
    : row.skuMoved
      ? O.some("sku")
      : A.findFirst(otherFields, (field) => row.stale(field) && row.changed(field))

/** Where a row whose kept twin was taken back stands: left out still, no longer as kept, or open again. */
const placeOfTwin = (place: RowDecision["place"]): RowDecision["place"] =>
  RowPlace.guards.LeftOut(place) ? RowPlace.cases.LeftOut.make({ wasKept: false }) : RowPlace.cases.Open.make({})

// One row judged: what of its decision stands, and what was taken back, in the order the screen names them.
const judgeRow = (input: {
  readonly rowId: string
  readonly decision: RowDecision
  readonly stale: (field: string) => boolean
  readonly changed: (field: Field) => boolean
}): { readonly decision: RowDecision; readonly taken: ReadonlyArray<StaleAccept> } => {
  const { rowId, decision, stale } = input
  const skuMoved = stale("sku")
  const storedBy = storedByOf({ decision, skuMoved, stale, changed: input.changed })
  const twin = skuMoved && hasKeep(decision)
  const taken: ReadonlyArray<StaleAccept> = [
    ...A.map(A.filter(decision.accepted, stale), (field) => StaleAccept.make({ rowId, field, kind: "Accept" })),
    ...A.map(A.filter(decision.reverted, stale), (field) => StaleAccept.make({ rowId, field, kind: "Undo" })),
    ...O.match(storedBy, {
      onNone: A.empty,
      onSome: (field) => [StaleAccept.make({ rowId, field, kind: "Stored" })]
    }),
    ...(twin ? [StaleAccept.make({ rowId, field: "sku", kind: "Twin" })] : [])
  ]
  return {
    decision: Struct.assign(decision, {
      accepted: A.filter(decision.accepted, (field) => !stale(field)),
      reverted: A.filter(decision.reverted, (field) => !stale(field)),
      stored: O.isSome(storedBy) ? StoredChoice.cases.Undecided.make({}) : decision.stored,
      place: twin ? placeOfTwin(decision.place) : decision.place
    }),
    taken
  }
}

/**
 * The Replaces and Keep-storeds among these decisions whose row may compare otherwise with its stored item because a
 * field other than the SKU was matched again after the row's revision (`madeOn`, 0 when the request names none): one
 * question a row, however many fields moved. Only these need the file's review to settle; a SKU matched again takes
 * every one back without it.
 *
 * @category getters
 */
export const comparisonQuestions = (input: {
  readonly choices: ReadonlyArray<MappingChoice>
  readonly moves: ReadonlyArray<ColumnMove>
  readonly madeOn: R.ReadonlyRecord<string, number>
  readonly set: SavedDecisions
}): ReadonlyArray<ComparisonQuestion> =>
  A.flatMap(R.toEntries(input.set), ([rowId, decision]) => {
    const made = madeOnOf(input.madeOn, rowId)
    const stale = matchedAfter(input)(made)
    if (StoredChoice.guards.Undecided(decision.stored) || stale("sku")) return []
    const moved = A.filter(otherFields, (field) => stale(field))
    if (A.isReadonlyArrayEmpty(moved)) return []
    const now = judgeRow({ rowId, decision, stale, changed: () => false }).decision
    return [
      ComparisonQuestion.make({
        rowId,
        fields: A.map(moved, (field) => ({ field, made })),
        decided: made,
        asMade: decision,
        now
      })
    ]
  })

/**
 * Decisions as they may be applied, each row judged on the revision it was made on (`madeOn`; 0 when the request
 * names none), and what was taken back, named with its kind and the field whose column was matched again:
 *
 * **Details**
 *
 * - an accept or an undone fix of a field matched again after the row's revision ("accept", "undo");
 * - a Replace or a Keep-stored made before the SKU was matched again ("stored", field "sku"): the row's stored choice
 *   is undecided again;
 * - a keep-one-of-two made before the SKU was matched again ("twin", field "sku"): the row's place is open again, and
 *   a row left out stays left out;
 * - a Replace or a Keep-stored made before another field was matched again, only on a row in `changed` for that field
 *   ("stored", that field); a Replace on a row whose comparison did not change stands.
 *
 * **Example** (Take back both parts of a stale row decision)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as A from "effect/Array"
 * import { ColumnMove } from "@inventory/catalog-contract/Import/values/ColumnMove.value"
 * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 * import { ComparisonChanged } from "@inventory/catalog-domain/Import/Rematch.rules"
 * import { withoutStaleDecisions } from "@inventory/catalog-domain/Import/Rematch.rules"
 *
 * const move = ColumnMove.make({
 *   field: "unitCost", at: 12, was: O.some(0), column: O.some(1), knownFrom: O.none()
 * })
 * const decision = RowDecision.fromFlags({ accepted: ["unitCost"], stored: "Replace" })
 * const judged = withoutStaleDecisions({
 *   choices: [], moves: [move], madeOn: { "row-55": 11 }, set: { "row-55": decision },
 *   changed: [ComparisonChanged.make({ rowId: "row-55", field: "unitCost" })]
 * })
 *
 * A.map(judged.notApplied, ({ rowId, field, kind }) => [rowId, field, kind])
 * // => [["row-55", "unitCost", "Accept"], ["row-55", "unitCost", "Stored"]]
 * judged.applied["row-55"]?.stored.kind // => "Undecided"
 * ```
 *
 * @category getters
 */
export const withoutStaleDecisions = (input: {
  readonly choices: ReadonlyArray<MappingChoice>
  readonly moves: ReadonlyArray<ColumnMove>
  readonly madeOn: R.ReadonlyRecord<string, number>
  readonly set: SavedDecisions
  readonly changed: ReadonlyArray<ComparisonChanged>
}): { readonly applied: SavedDecisions; readonly notApplied: ReadonlyArray<StaleAccept> } => {
  // Looked up once a row: a file may have 50,000 of them.
  const changedKey = (row: { readonly rowId: string; readonly field: string }): string => `${row.field}:${row.rowId}`
  const changed = HashSet.fromIterable(A.map(input.changed, changedKey))
  const judged = R.map(input.set, (decision, rowId) =>
    judgeRow({
      rowId,
      decision,
      stale: matchedAfter(input)(madeOnOf(input.madeOn, rowId)),
      changed: (field) => HashSet.has(changed, changedKey({ rowId, field }))
    })
  )
  return {
    applied: R.map(judged, (row) => row.decision),
    notApplied: A.flatMap(R.values(judged), (row) => row.taken)
  }
}

// How a row compares with its stored item, as the review draws it: whether it reads as an item at all, and where it
// differs. A row that does not read is not compared, so "no difference" alone cannot tell it from a row that agrees.
type RowComparison = { readonly reads: boolean; readonly stored: ReadonlyArray<StoredDifference> }

/** A row's comparison with its stored item, by its id: none when the review has no such row. */
type Compare = (rowId: string) => O.Option<RowComparison>

const hasDifference = A.containsWith(StoredDifference.equivalence)

// The same differences in any order: a row's stored differences are a set, whatever order the review drew them in.
const sameDifferences: {
  (a: ReadonlyArray<StoredDifference>, b: ReadonlyArray<StoredDifference>): boolean
  (b: ReadonlyArray<StoredDifference>): (a: ReadonlyArray<StoredDifference>) => boolean
} = dual(
  2,
  (a: ReadonlyArray<StoredDifference>, b: ReadonlyArray<StoredDifference>): boolean =>
    a.length === b.length && A.every(a, (one) => hasDifference(b, one))
)

const sameComparison: {
  (a: O.Option<RowComparison>, b: O.Option<RowComparison>): boolean
  (b: O.Option<RowComparison>): (a: O.Option<RowComparison>) => boolean
} = dual(2, (a: O.Option<RowComparison>, b: O.Option<RowComparison>): boolean =>
  O.isNone(a)
    ? O.isNone(b)
    : O.isSome(b) && a.value.reads === b.value.reads && sameDifferences(a.value.stored, b.value.stored)
)

// The decision as the row read before `field` was matched again, for that field only: what the re-match of another
// field takes back in any case is left out on both sides, so a change is told against this field alone.
const beforeOnly: {
  (question: ComparisonQuestion, field: Field): RowDecision
  (field: Field): (question: ComparisonQuestion) => RowDecision
} = dual(2, (question: ComparisonQuestion, field: Field): RowDecision =>
  Struct.assign(question.now, {
    accepted: A.filter(
      question.asMade.accepted,
      (accepted) => accepted === field || A.contains(question.now.accepted, accepted)
    ),
    reverted: A.filter(
      question.asMade.reverted,
      (reverted) => reverted === field || A.contains(question.now.reverted, reverted)
    )
  })
)

// A field and the column a comparison reads it from, whatever it reads now.
type Pin = { readonly field: Field; readonly column: O.Option<number> }
const pinsKey = (pins: ReadonlyArray<Pin>): string =>
  A.join(
    A.map(pins, (pin) => `${pin.field}:${String(pin.column)}`),
    ","
  )

/**
 * Of the questions (at most one a row), the rows whose comparison with their stored item changed because fields were
 * matched again. The row is judged as a whole: how it compares (whether it reads as an item, and every difference with
 * its stored text and file text) with every field matched again on the column it read when the decision was made, the
 * decision as made, against how it compares now. A row that read on one side and not on the other changed, whatever its
 * differences said; fields that each read the same column again changed nothing; a column not known (`columnAt` none)
 * counts as changed. Judged field by field with the others already moved, a row two moves stopped reading would look
 * unread on both sides of each. A changed row is named by the first field (in the item's order) whose own move, the
 * others as they read now, changes the comparison; by the first moved field when none does alone.
 *
 * @category getters
 */
export const comparisonsChanged = (input: {
  readonly table: StagedTable
  readonly choices: ReadonlyArray<MappingChoice>
  readonly moves: ReadonlyArray<ColumnMove>
  readonly storedItems: ReadonlyArray<ItemFields>
  readonly createdIds: ReadonlyArray<string>
  readonly suggestions: ReadonlyArray<Suggestion>
  readonly itemsOf: ItemsOfRow
  readonly questions: ReadonlyArray<ComparisonQuestion>
}): ReadonlyArray<ComparisonChanged> => {
  const now = columnsOf({ head: StagedHead.make(input.table), choices: input.choices })
  return changedComparisons({
    ...input,
    now,
    columnThen: columnAt({ choices: input.choices, moves: input.moves, now })
  })
}

/** What a comparison with the stored items is worked out from: the file, and what the review reads beside it. */
type ComparedWith = {
  readonly table: StagedTable
  readonly storedItems: ReadonlyArray<ItemFields>
  readonly createdIds: ReadonlyArray<string>
  readonly suggestions: ReadonlyArray<Suggestion>
  readonly itemsOf: ItemsOfRow
}

// The one judgement of a comparison, whichever way the columns are known: `choices` and `now` say what every field
// reads after the match, `columnThen` the column a field read on a past revision or matching (none when it is not
// known).
const changedComparisons = (
  input: ComparedWith & {
    readonly choices: ReadonlyArray<MappingChoice>
    readonly now: (field: Field) => O.Option<number>
    readonly columnThen: ColumnThen
    readonly questions: ReadonlyArray<ComparisonQuestion>
  }
): ReadonlyArray<ComparisonChanged> => {
  const { now, columnThen } = input
  const read = A.map(input.questions, (question) => ({
    question,
    moved: A.filter(
      A.map(question.fields, ({ field, made }) => ({ field, was: columnThen(field, made) })),
      ({ field, was }) => !O.exists(was, (column) => sameColumn(column, now(field)))
    )
  }))
  const unknown = A.filterMap(
    read,
    Filter.fromPredicateOption(({ question, moved }) =>
      O.map(
        A.findFirst(moved, ({ was }) => O.isNone(was)),
        ({ field }) => ComparisonChanged.make({ rowId: question.rowId, field })
      )
    )
  )
  const known = A.filterMap(
    read,
    Filter.fromPredicateOption(({ question, moved }) =>
      O.map(O.all(A.map(moved, ({ field, was }) => O.map(was, (column): Pin => ({ field, column })))), (pins) => ({
        question,
        pins
      }))
    )
  )
  const asked = A.filter(known, ({ pins }) => A.isReadonlyArrayNonEmpty(pins))
  if (A.isReadonlyArrayEmpty(asked)) return unknown
  const comparisonOf: {
    (decisions: SavedDecisions): (choices: ReadonlyArray<MappingChoice>) => Compare
    (choices: ReadonlyArray<MappingChoice>, decisions: SavedDecisions): Compare
  } = dual(2, (choices: ReadonlyArray<MappingChoice>, decisions: SavedDecisions): Compare => {
    const reviewed = review({
      formatters: englishReviewFormatters,
      table: input.table,
      choices,
      decisions: carryDecisions({ table: input.table, choices, decisions, mode: ruleFixes, itemsOf: input.itemsOf }),
      storedItems: input.storedItems,
      createdIds: input.createdIds,
      itemsOf: input.itemsOf,
      suggestions: input.suggestions
    })
    // Keyed by plain text: a question names its row as the request did.
    const byId: R.ReadonlyRecord<string, (typeof reviewed.rows)[number]> = R.fromIterableBy(
      reviewed.rows,
      (row) => row.id
    )
    return (rowId: string): O.Option<RowComparison> =>
      O.map(R.get(byId, rowId), (row) => ({ reads: readsAsItem(row.values), stored: row.stored }))
  })
  // Every field on the column it reads now, but those pinned to the column they read then.
  const pinned = (pins: ReadonlyArray<Pin>): ReadonlyArray<MappingChoice> =>
    A.map(fields, (field): MappingChoice =>
      MappingChoice.make({
        field,
        column: O.match(
          A.findFirst(pins, (pin) => pin.field === field),
          { onNone: () => now(field), onSome: (pin) => pin.column }
        ),
        by: "Person",
        at: 0
      })
    )
  const nowComparison = comparisonOf(
    input.choices,
    R.fromIterableWith(asked, ({ question }) => [question.rowId, question.now] as const)
  )
  type Judged = { readonly question: ComparisonQuestion; readonly pins: ReadonlyArray<Pin> }
  // Of these rows, the ones that compare otherwise under their pins than now: one review for the rows pinned alike.
  const otherwise: {
    (decisionOfRow: (row: Judged) => RowDecision): (rows: ReadonlyArray<Judged>) => ReadonlyArray<Judged>
    (rows: ReadonlyArray<Judged>, decisionOfRow: (row: Judged) => RowDecision): ReadonlyArray<Judged>
  } = dual(2, (rows: ReadonlyArray<Judged>, decisionOfRow: (row: Judged) => RowDecision): ReadonlyArray<Judged> =>
    A.flatMap(R.values(A.groupBy(rows, ({ pins }) => pinsKey(pins))), (group) => {
      const thenComparison = comparisonOf(
        pinned(A.headNonEmpty(group).pins),
        R.fromIterableWith(group, (row) => [row.question.rowId, decisionOfRow(row)] as const)
      )
      return A.filter(
        group,
        ({ question }) => !sameComparison(thenComparison(question.rowId), nowComparison(question.rowId))
      )
    })
  )
  const changed = otherwise(asked, ({ question }) => question.asMade)
  // Only to name a row two or more fields moved under: which of them changes the comparison alone.
  const alone = otherwise(
    A.flatMap(changed, ({ question, pins }) =>
      pins.length < 2 ? [] : A.map(pins, (pin) => ({ question, pins: [pin] }))
    ),
    ({ question, pins }) =>
      O.match(A.head(pins), { onNone: () => question.now, onSome: (pin) => beforeOnly(question, pin.field) })
  )
  // The pins of each row that changes it alone, by row: looked up once a row, however many rows there are.
  const aloneOf = A.groupBy(alone, ({ question }) => question.rowId)
  const named = A.filterMap(
    changed,
    Filter.fromPredicateOption(({ question, pins }) => {
      // The row judged alone, when it was: read as none or one list of judgements.
      const own = A.flatMap(
        O.match(R.get(aloneOf, question.rowId), { onNone: A.empty, onSome: identity }),
        (row) => row.pins
      )
      return A.findFirst(pins, (pin) => A.some(own, (one) => one.field === pin.field)).pipe(
        O.orElse(() => A.head(pins)),
        O.map(({ field }) => ComparisonChanged.make({ rowId: question.rowId, field }))
      )
    })
  )
  return [...unknown, ...named]
}

/**
 * Every matching of an import, read from its events: the staging's columns as matching 0, then each match's columns
 * with its matching and change. Each text is read by the one encoder of `Columns` (`ColumnsText`); a text it does not
 * read fails the read, so no column is guessed.
 *
 * **Example** (Read the staging and the subsequent matching)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Effect from "effect/Effect"
 * import * as S from "effect/Schema"
 * import { ColumnAt, ColumnsText, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
 * import * as ImportStaged from "@inventory/catalog-domain/Import/events/ImportStaged.event"
 * import * as ColumnMatched from "@inventory/catalog-domain/Import/events/ColumnMatched.event"
 * import { columnsAtOf } from "@inventory/catalog-domain/Import/Rematch.rules"
 *
 * const initialColumns = { ...fieldColumnsOf([]), unitCost: ColumnAt.make({ index: 0 }) }
 * const laterColumns = { ...fieldColumnsOf([]), unitCost: ColumnAt.make({ index: 1 }) }
 * const staged = ImportStaged.Event.make({
 *   organizationId: "org-1", fileName: "bolts.csv", rows: 2, by: "ana",
 *   columns: Effect.runSync(S.encodeEffect(ColumnsText)(initialColumns))
 * })
 * const matched = ColumnMatched.Event.make({
 *   change: 4, matching: 1, by: "ana",
 *   columns: Effect.runSync(S.encodeEffect(ColumnsText)(laterColumns))
 * })
 * const matchings = Effect.runSync(columnsAtOf([staged, matched]))
 * A.map(matchings, ({ matching, change }) => [matching, change]) // => [[0, 0], [1, 4]]
 * ```
 *
 * @category getters
 */
export const columnsAtOf = Effect.fn("Rematch.columnsAtOf")(function* (
  events: ReadonlyArray<ImportEvent>
): Effect.fn.Return<ColumnsAt, S.SchemaError> {
  const said = A.flatMap(events, (event) =>
    ImportEvent.guards.ImportStaged(event)
      ? [{ matching: 0, change: 0, text: event.columns }]
      : ImportEvent.guards.ColumnMatched(event)
        ? [{ matching: event.matching, change: event.change, text: event.columns }]
        : []
  )
  const read = yield* Effect.forEach(
    said,
    ({ matching, change, text }) =>
      Effect.map(ColumnsText.decodeEffect(text), (columns) => MatchingColumns.make({ matching, change, columns })),
    { concurrency: 1 }
  )
  // A staging starts the list again: the import's columns before it are no columns of this file.
  return A.reduce(read, A.empty<MatchingColumns>(), (list, entry) =>
    entry.matching === 0 ? [entry] : [...list, entry]
  )
})

// Every field on the column it reads under these columns, as a person's choice: what the review is asked with.
const choicesOf = (read: (field: Field) => O.Option<number>): ReadonlyArray<MappingChoice> =>
  A.map(fields, (field): MappingChoice => MappingChoice.make({ field, column: read(field), by: "Person", at: 0 }))

// One part an act on a group laid on one row, and that act.
type Laid = { readonly group: GroupMade; readonly patch: GroupPatch }
// One row's decisions as they stand while the matches are read: its own, and each group part laid over it, oldest
// first, each without what an earlier match took back.
type RowMade = { readonly own: O.Option<OwnMade>; readonly laid: ReadonlyArray<Laid> }

const byChange = Order.mapInput(Order.Number, (group: GroupMade) => group.change)
const byMatching = Order.mapInput(Order.Number, (entry: MatchingColumns) => entry.matching)

// Each row's own decision and the parts of every group laid over it: a group whose change is not after the row's own
// decision is not laid over it, as the fold reads it. Groups taken back are kept: one may have been in force when a
// match landed.
const rowsMade = (made: DecisionsMade): R.ReadonlyRecord<string, RowMade> => {
  // Each row a part names once, in the order the groups were decided and their parts listed.
  const laid = A.groupBy(
    A.flatMap(A.sort(made.groups, byChange), (group: GroupMade) =>
      A.flatMap(group.parts, (part) =>
        HashSet.fromIterable(part.rows).pipe(
          A.fromIterable,
          A.filterMap((row) =>
            O.exists(R.get(made.own, row), (own) => group.change <= own.change)
              ? Result.failVoid
              : Result.succeed({ row, part: { group, patch: part.patch } })
          )
        )
      )
    ),
    ({ row }) => row
  )
  const partsOf = (row: string): ReadonlyArray<Laid> =>
    O.match(R.get(laid, row), { onNone: A.empty, onSome: A.map(({ part }) => part) })
  const ownRows = R.map(made.own, (own, row): RowMade => ({ own: O.some(own), laid: partsOf(row) }))
  const groupRows = R.map(
    R.filter(laid, (_parts, row) => !R.has(made.own, row)),
    (_parts, row): RowMade => ({ own: O.none(), laid: partsOf(row) })
  )
  return R.union(ownRows, groupRows, (own) => own)
}

// What a row reads as through these sources: its own decision, then each part laid, in order. None: nothing said.
const readThrough: {
  (laid: ReadonlyArray<Laid>): (own: O.Option<RowDecision>) => O.Option<RowDecision>
  (own: O.Option<RowDecision>, laid: ReadonlyArray<Laid>): O.Option<RowDecision>
} = dual(2, (own: O.Option<RowDecision>, laid: ReadonlyArray<Laid>): O.Option<RowDecision> =>
  A.reduce(laid, own, (decision, part) => decision.pipe(applyPatch(part.patch), O.some))
)

const fieldNamed = O.liftPredicate(Field.is)

// What a match takes from one group part by its columns alone: an accept or an undone fix of a field it moved, and a
// Replace, a Keep-stored or a keep that rests on the SKU when it moved the SKU.
const partTaken: {
  (moved: (field: string) => boolean): (patch: GroupPatch) => O.Option<readonly [Field, TakenBackKind]>
  (patch: GroupPatch, moved: (field: string) => boolean): O.Option<readonly [Field, TakenBackKind]>
} = dual(2, (patch: GroupPatch, moved: (field: string) => boolean): O.Option<readonly [Field, TakenBackKind]> =>
  GroupPatch.match(patch, {
    Accept: ({ column }) =>
      moved(column) ? O.map(fieldNamed(column), (field) => [field, "Accept"] as const) : O.none(),
    Revert: ({ column }) => (moved(column) ? O.map(fieldNamed(column), (field) => [field, "Undo"] as const) : O.none()),
    Stored: () => (moved("sku") ? O.some(["sku", "Stored"] as const) : O.none()),
    Keep: () => (moved("sku") ? O.some(["sku", "Twin"] as const) : O.none()),
    Edit: () => O.none(),
    LeaveOut: () => O.none(),
    PutBack: () => O.none()
  })
)

// One match read over every row: the columns before it and after it, the decisions as they stood, and what it took.
const atMatch = (
  input: ComparedWith & {
    readonly before: MatchingColumns
    readonly after: MatchingColumns
    readonly rows: R.ReadonlyRecord<string, RowMade>
  }
): { readonly rows: R.ReadonlyRecord<string, RowMade>; readonly taken: ReadonlyArray<TakenBack> } => {
  const { before, after } = input
  const columnCount = input.table.columns.length
  const was = (field: Field) => columnRead(before.columns, { field, columnCount })
  const now = (field: Field) => columnRead(after.columns, { field, columnCount })
  const moved = A.filter(fields, (field) => !sameColumn(was(field), now(field)))
  if (A.isReadonlyArrayEmpty(moved) || after.matching <= before.matching) return { rows: input.rows, taken: [] }
  const movedNames = HashSet.fromIterable<string>(moved)
  const isMoved = (field: string): boolean => HashSet.has(movedNames, field)
  const others = A.filter(moved, (field) => field !== "sku")
  // Only what was made before the match and stood when it landed is judged by it.
  const ownJudged = (own: OwnMade): boolean => own.madeOn < after.matching
  const groupJudged = (group: GroupMade): boolean =>
    group.madeOn < after.matching
    && group.change < after.change
    && (group.undoneAt === 0 || group.undoneAt > after.change)
  const taken: {
    (field: Field, kind: TakenBackKind, group: O.Option<number>): (rowId: string) => TakenBack
    (rowId: string, field: Field, kind: TakenBackKind, group: O.Option<number>): TakenBack
  } = dual(4, (rowId: string, field: Field, kind: TakenBackKind, group: O.Option<number>): TakenBack =>
    TakenBack.make({ rowId, field, kind, matching: after.matching, group })
  )

  // First what the moved columns take alone, from the row's own decision and from each group part.
  const byColumns = R.map(input.rows, (row, rowId) => {
    const own = row.own.pipe(
      O.filter(ownJudged),
      O.map((own) => [own, judgeRow({ rowId, decision: own.decision, stale: isMoved, changed: () => false })] as const)
    )
    const parts = A.map(row.laid, (part) => ({
      part,
      taken: groupJudged(part.group) ? partTaken(part.patch, isMoved) : O.none()
    }))
    const judgedLaid = A.filter(row.laid, (part) => groupJudged(part.group))
    return {
      row: {
        own: O.match(own, {
          onNone: () => row.own,
          onSome: ([made, judged]) => O.some({ ...made, decision: judged.decision })
        }),
        laid: A.filterMap(parts, ({ part, taken }) => (O.isSome(taken) ? Result.failVoid : Result.succeed(part)))
      },
      taken: [
        ...A.flatMap(A.fromOption(own), ([, judged]) =>
          A.filterMap(
            judged.taken,
            Filter.fromPredicateOption((one) =>
              O.map(fieldNamed(one.field), (field) => taken(rowId, field, one.kind, O.none()))
            )
          )
        ),
        ...A.filterMap(
          parts,
          Filter.fromPredicateOption(({ part, taken: one }) =>
            O.map(one, ([field, kind]) => taken(rowId, field, kind, O.some(part.group.change)))
          )
        )
      ],
      // What the row read as when the match landed, from what stood then.
      asLanded: row.own.pipe(
        O.filter(ownJudged),
        O.map((own) => own.decision),
        readThrough(judgedLaid)
      )
    }
  })

  // Then a Replace or Keep-stored the SKU's move did not take: taken back where the row's comparison with its stored
  // item changed because another field moved.
  const storedJudged = (row: RowMade): boolean =>
    row.own.pipe(
      O.filter(ownJudged),
      O.exists((own) => !StoredChoice.guards.Undecided(own.decision.stored))
    ) || A.some(row.laid, (part) => groupJudged(part.group) && GroupPatch.guards.Stored(part.patch))
  const questions =
    isMoved("sku") || A.isReadonlyArrayEmpty(others)
      ? []
      : A.flatMap(R.toEntries(byColumns), ([rowId, judged]): ReadonlyArray<ComparisonQuestion> =>
          // A row with a Replace or Keep-stored judged has a decision judged, so it reads as one on both sides.
          storedJudged(judged.row)
            ? judged.asLanded.pipe(
                O.zipWith(
                  judged.row.own.pipe(
                    O.filter(ownJudged),
                    O.map((own) => own.decision),
                    readThrough(A.filter(judged.row.laid, (part) => groupJudged(part.group)))
                  ),
                  (asMade, now) =>
                    ComparisonQuestion.make({
                      rowId,
                      fields: A.map(others, (field) => ({ field, made: before.matching })),
                      decided: before.matching,
                      asMade,
                      now
                    })
                ),
                A.fromOption
              )
            : []
        )
  const changed: R.ReadonlyRecord<string, Field> = A.isReadonlyArrayEmpty(questions)
    ? R.empty<string, Field>()
    : R.fromIterableWith(
        changedComparisons({
          ...input,
          choices: choicesOf(now),
          now,
          columnThen: dual(2, (field: Field, _made: number): O.Option<O.Option<number>> => O.some(was(field))),
          questions
        }),
        (row) => [row.rowId, row.field] as const
      )
  const judged = R.map(byColumns, (judged, rowId) =>
    O.match(R.get(changed, rowId), {
      onNone: () => judged,
      onSome: (field) => ({
        row: {
          own: O.map(judged.row.own, (own) =>
            ownJudged(own)
              ? { ...own, decision: Struct.assign(own.decision, { stored: StoredChoice.cases.Undecided.make({}) }) }
              : own
          ),
          laid: A.filter(judged.row.laid, (part) => !(groupJudged(part.group) && GroupPatch.guards.Stored(part.patch)))
        },
        taken: [
          ...judged.taken,
          ...A.flatMap(judged.row.own.pipe(O.filter(ownJudged), A.fromOption), (own) =>
            StoredChoice.guards.Undecided(own.decision.stored) ? [] : [taken(rowId, field, "Stored", O.none())]
          ),
          ...A.filterMap(judged.row.laid, (part) =>
            groupJudged(part.group) && GroupPatch.guards.Stored(part.patch)
              ? Result.succeed(taken(rowId, field, "Stored", O.some(part.group.change)))
              : Result.failVoid
          )
        ],
        asLanded: judged.asLanded
      })
    })
  )
  return { rows: R.map(judged, ({ row }) => row), taken: A.flatMap(R.values(judged), ({ taken }) => taken) }
}

/**
 * Find the decisions a new column match would take out of force.
 *
 * **Details**
 *
 * What the matches of one import put out of force, read from the columns at each matching (`columnsAt`, as
 * `columnsAtOf` folds them from the import's events), every decision with the matching it was made on (`made`), and the
 * file with what its review compares against (the stored items, the import's created rows and its suggestions). Each
 * match is read in turn, against the decisions that stood when it landed and were made before it, so a part taken back
 * stays taken back whatever a later match does. A match takes back, from a row's own decision and from each part a
 * group in force laid on the row alike:
 *
 * - an accept or an undone fix of a field whose column it moved ("accept", "undo");
 * - a Replace or a Keep-stored, and a keep of one of two, when it moved the SKU ("stored" and "twin", field "sku"); a
 *   row's own keep leaves it open again, a row left out stays left out;
 * - a Replace or a Keep-stored when it moved another field and the row's comparison with its stored item changed
 *   ("stored", that field), asked of the file's review as `comparisonsChanged` asks it: no row is judged here.
 *
 * Never a `decide` and never a second review: the screen and the projection that writes each row's decision both read
 * it. `reads` is what each row then reads as; `takenBack` names every part, oldest match first.
 *
 * **Gotchas**
 *
 * It reads the decisions that stand now: a row's own decision replaced since a match is not there to be judged, so what
 * one match took back is read when it lands, of the decisions then.
 *
 * **Example** (Take back an accepted proposal on a rematched field)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
 * import { StagedRow } from "@inventory/catalog-contract/Staging/values/StagedRow.value"
 * import { StagedCell } from "@inventory/catalog-contract/Staging/values/StagedCell.value"
 * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
 * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 * import { noHistory } from "@inventory/catalog-domain/Review/Review.rules"
 * import { ColumnAt, fieldColumnsOf } from "@inventory/catalog-domain/Import/values/FieldColumns.value"
 * import { DecisionsMade } from "@inventory/catalog-domain/Import/values/DecisionsMade.value"
 * import { MatchingColumns } from "@inventory/catalog-domain/Import/values/ColumnsAt.value"
 * import { outOfForce } from "@inventory/catalog-domain/Import/Rematch.rules"
 *
 * const table = StagedTable.make({
 *   fileName: "items.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
 *   columns: [StagedColumn.make({ index: 0, letter: "A", label: "uom" })],
 *   rows: [StagedRow.make({ rowNumber: 18, cells: [StagedCell.make({ text: "bx", shown: O.none() })] })]
 * })
 * const before = { ...fieldColumnsOf([]), unitCost: ColumnAt.make({ index: 0 }) }
 * const columnsAt = [
 *   MatchingColumns.make({ matching: 1, change: 3, columns: before }),
 *   MatchingColumns.make({ matching: 2, change: 5, columns: fieldColumnsOf([]) })
 * ]
 * const decision = RowDecision.fromFlags({ accepted: ["unitCost"] })
 * const made = DecisionsMade.make({ own: { "row-18": { change: 4, madeOn: 1, decision } }, groups: [] })
 * const found = outOfForce({ columnsAt, made, table, ...noHistory, storedItems: [] })
 *
 * A.map(found.takenBack, ({ rowId, field, kind, matching }) => [rowId, field, kind, matching])
 * // => [["row-18", "unitCost", "Accept", 2]]
 * ```
 *
 * @category getters
 */
export const outOfForce = (
  input: ComparedWith & { readonly columnsAt: ColumnsAt; readonly made: DecisionsMade }
): OutOfForce => {
  const matchings = A.sort(input.columnsAt, byMatching)
  const read = A.reduce(
    A.zip(matchings, A.drop(matchings, 1)),
    { rows: rowsMade(input.made), taken: A.empty<TakenBack>() },
    (sofar, [before, after]) => {
      const one = atMatch({ ...input, before, after, rows: sofar.rows })
      return { rows: one.rows, taken: [...sofar.taken, ...one.taken] }
    }
  )
  return OutOfForce.make({ reads: readsOf(read.rows), takenBack: read.taken })
}

/**
 * What the decisions made read as when the store holds no file for the import: no column of a match reads, so no match
 * moves one and none takes anything back. It is what `outOfForce` finds for the same decisions over a file of no
 * columns, which no staged table can be.
 *
 * **Example** (Keep a row’s decision when no file can supply a match)
 *
 * ```ts
 * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 * import { DecisionsMade } from "@inventory/catalog-domain/Import/values/DecisionsMade.value"
 * import { outOfForceWithoutFile } from "@inventory/catalog-domain/Import/Rematch.rules"
 *
 * const decision = RowDecision.fromFlags({ accepted: ["unitCost"] })
 * const made = DecisionsMade.make({ own: { "row-55": { change: 4, madeOn: 1, decision } }, groups: [] })
 * const found = outOfForceWithoutFile(made)
 *
 * found.reads["row-55"]?.accepted // => ["unitCost"]
 * found.takenBack // => []
 * ```
 *
 * @category getters
 */
export const outOfForceWithoutFile = (made: DecisionsMade): OutOfForce =>
  OutOfForce.make({ reads: readsOf(rowsMade(made)), takenBack: [] })

// Each row as its own decision and the group parts still in force read together; a row with neither reads as nothing.
const readsOf = (rows: R.ReadonlyRecord<string, RowMade>): SavedDecisions =>
  R.filterMap(rows, (row) =>
    row.own.pipe(
      O.map((own) => own.decision),
      readThrough(A.filter(row.laid, (part) => part.group.undoneAt === 0)),
      O.match({ onNone: () => Result.failVoid, onSome: Result.succeed })
    )
  )

/**
 * What one match took back, as `takenBackOfMatch` names it: each part of that matching by row, field and kind, a part
 * that several of a row's decisions held named once.
 *
 * **Details**
 *
 * `takenBackOfMatch({ revision, by, matched, reads, savedAt, notApplied: takenBackAt(found, 2) })`
 *
 * @category getters
 */
export const takenBackAt: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Read only the take-backs made by this matching)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { OutOfForce } from "@inventory/catalog-domain/Import/values/OutOfForce.value"
   * import { TakenBack } from "@inventory/catalog-domain/Import/values/TakenBack.value"
   * import { takenBackAt } from "@inventory/catalog-domain/Import/Rematch.rules"
   *
   * const takenBack = [
   *   TakenBack.make({ rowId: "row-4", field: "sku", kind: "Stored", matching: 1, group: O.none() }),
   *   TakenBack.make({ rowId: "row-9", field: "unitCost", kind: "Accept", matching: 2, group: O.none() })
   * ]
   * const found = OutOfForce.make({ reads: {}, takenBack })
   *
   * takenBackAt(2)(found)[0]?.rowId // => "row-9"
   * ```
   */
  (matching: number): (found: OutOfForce) => ReadonlyArray<StaleAccept>
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Read only the take-backs made by this matching)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { OutOfForce } from "@inventory/catalog-domain/Import/values/OutOfForce.value"
   * import { TakenBack } from "@inventory/catalog-domain/Import/values/TakenBack.value"
   * import { takenBackAt } from "@inventory/catalog-domain/Import/Rematch.rules"
   *
   * const takenBack = [
   *   TakenBack.make({ rowId: "row-4", field: "sku", kind: "Stored", matching: 1, group: O.none() }),
   *   TakenBack.make({ rowId: "row-9", field: "unitCost", kind: "Accept", matching: 2, group: O.none() })
   * ]
   * const found = OutOfForce.make({ reads: {}, takenBack })
   *
   * takenBackAt(found, 2)[0]?.rowId // => "row-9"
   * ```
   */
  (found: OutOfForce, matching: number): ReadonlyArray<StaleAccept>
} = dual(2, (found: OutOfForce, matching: number): ReadonlyArray<StaleAccept> =>
  A.dedupeWith(
    A.map(
      A.filter(found.takenBack, (part) => part.matching === matching),
      (part): StaleAccept => StaleAccept.make({ rowId: part.rowId, field: part.field, kind: part.kind })
    ),
    StaleAccept.equivalence
  )
)

/**
 * Whether what a judgement read is still so: the organization's items (`items`, every one it has) under its keys are
 * exactly the items it found, each at the revision it found; the import's created rows (`created`) are the ones it
 * found; and its suggestions (`suggestions`) are the ones it found. The in-memory store's form of the check the D1
 * store makes in its write; true when nothing was read.
 *
 * **Example** (Reject a comparison after the stored item is edited)
 *
 * ```ts
 * import { ItemAsRead, ItemsAsRead } from "@inventory/catalog-domain/Import/values/ItemsAsRead.value"
 * import { ItemId } from "@inventory/catalog-contract/values/ItemId.id"
 * import { stillAsRead } from "@inventory/catalog-domain/Import/Rematch.rules"
 *
 * const id = ItemId.make("10000000-0000-4000-8000-000000000010")
 * const read = ItemsAsRead.cases.Performed.make({
 *   keys: ["BLT-0008"], items: [ItemAsRead.make({ id, revision: 1 })], created: [], suggestions: []
 * })
 * const unchanged = { items: [{ id, sku: "BLT-0008", revision: 1 }], created: [], suggestions: [] }
 * const edited = { ...unchanged, items: [{ id, sku: "BLT-0008", revision: 2 }] }
 *
 * stillAsRead(read)(unchanged) // => true
 * stillAsRead(read)(edited) // => false
 * ```
 *
 * @category predicates
 */
export const stillAsRead =
  (read: ItemsAsRead) =>
  (now: {
    readonly items: ReadonlyArray<{ readonly id: string; readonly sku: string; readonly revision: number }>
    readonly created: ReadonlyArray<{ readonly rowNumber: number; readonly part: number }>
    readonly suggestions: ReadonlyArray<string>
  }): boolean =>
    ItemsAsRead.match(read, {
      Skipped: () => true,
      Performed: (performed) => {
        const keys = HashSet.fromIterable(performed.keys)
        const under = A.filter(now.items, (item) => HashSet.has(keys, skuKey(item)))
        const sameItems =
          under.length === performed.items.length
          && A.every(performed.items, (seen) =>
            A.some(under, (item) => item.id === seen.id && item.revision === seen.revision)
          )
        const sameCreated =
          now.created.length === performed.created.length
          && A.every(performed.created, (seen) =>
            A.some(now.created, (row) => row.rowNumber === seen.rowNumber && row.part === seen.part)
          )
        const sameSuggestions =
          now.suggestions.length === performed.suggestions.length
          && A.every(performed.suggestions, (seen) => A.contains(now.suggestions, seen))
        return sameItems && sameCreated && sameSuggestions
      }
    })

/**
 * The outcome of a comparison question on one try.
 *
 * **Details**
 *
 * One question to the file's review, and whether one try of a request found the row's comparison changed.
 *
 * @see {@link Answered.Encoded} for the `question` and `changed` fields
 * @category models
 */
export class Answered extends S.Opaque<Answered, { readonly brand: unique symbol }>()(
  S.Struct({
    question: ComparisonQuestion,
    changed: S.Boolean
  }).pipe($I.annotate("Answered", { description: "The outcome of a comparison question on one try." }))
) {}
export declare namespace Answered {
  /**
   * The `Answered` shape as it is encoded.
   *
   * @see {@link Answered} for the schema that checks the `question` and `changed` fields
   * @category models
   */
  export interface Encoded {
    readonly question: ComparisonQuestion.Encoded
    readonly changed: boolean
  }
}

/**
 * Whether two decisions on a row say the same thing, field for field: the one comparison every caller uses.
 *
 * @category predicates
 */
export const sameDecision: {
  /**
   * Data-last. Set the other arguments before supplying the input.
   *
   * **Example** (Compare independently made keep decisions)
   *
   * ```ts
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { sameDecision } from "@inventory/catalog-domain/Import/Rematch.rules"
   *
   * const first = RowDecision.fromFlags({ kept: true })
   * const second = RowDecision.fromFlags({ kept: true })
   * const after = sameDecision(second)(first)
   *
   * after // => true
   * ```
   */
  (that: RowDecision): (self: RowDecision) => boolean
  /**
   * Data-first. Pass the input before the other arguments.
   *
   * **Example** (Compare independently made keep decisions)
   *
   * ```ts
   * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
   * import { sameDecision } from "@inventory/catalog-domain/Import/Rematch.rules"
   *
   * const first = RowDecision.fromFlags({ kept: true })
   * const second = RowDecision.fromFlags({ kept: true })
   * const after = sameDecision(first, second)
   *
   * after // => true
   * ```
   */
  (self: RowDecision, that: RowDecision): boolean
} = dual(2, RowDecision.equivalence)

// The same making of the same decision, asked about the same fields. Not the revision its columns are looked up on: a
// match judges every stored decision as made on the revision it read, which a save on any other row moves between two
// tries. A decision made again in between, even to the same choice, was made on what the row compares with by then: it
// is another question (`decided`).
const sameQuestion: {
  (a: ComparisonQuestion, b: ComparisonQuestion): boolean
  (b: ComparisonQuestion): (a: ComparisonQuestion) => boolean
} = dual(
  2,
  (a: ComparisonQuestion, b: ComparisonQuestion): boolean =>
    a.rowId === b.rowId
    && a.decided === b.decided
    && a.fields.length === b.fields.length
    && A.every(a.fields, ({ field }, index) => field === b.fields[index]?.field)
    && sameDecision(a.asMade, b.asMade)
)

/**
 * The review's answer to one try of a request (a match, a save or a confirm worked out again because something it read
 * changed), held to what the earlier tries of the same request answered: a question asked before stands as taken back
 * only while every try found it so. A take-back comes from a column matched again after the decision, never from an
 * item stocked or edited, a created row or a suggestion that changed between two tries: those can drop a take-back an
 * earlier try found (what it rested on is gone), never add one. A question no earlier try asked (the row was decided
 * again in between, to another choice or to the same one) takes this try's answer. `answered` is what the next try is
 * held to.
 *
 * **Example** (Keep a replace when a retry alone finds a difference)
 *
 * ```ts
 * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 * import { Answered, ComparisonChanged, ComparisonQuestion } from "@inventory/catalog-domain/Import/Rematch.rules"
 * import { answeredAcrossTries } from "@inventory/catalog-domain/Import/Rematch.rules"
 *
 * const decision = RowDecision.fromFlags({ stored: "Replace" })
 * const question = ComparisonQuestion.make({
 *   rowId: "row-2", fields: [{ field: "unitCost", made: 1 }], decided: 2, asMade: decision, now: decision
 * })
 * const changed = [ComparisonChanged.make({ rowId: "row-2", field: "unitCost" })]
 * const retried = answeredAcrossTries({
 *   earlier: [Answered.make({ question, changed: false })], questions: [question], changed
 * })
 *
 * retried.changed // => []
 * retried.answered[0]?.changed // => false
 * ```
 *
 * @category getters
 */
export const answeredAcrossTries = (input: {
  readonly earlier: ReadonlyArray<Answered>
  readonly questions: ReadonlyArray<ComparisonQuestion>
  readonly changed: ReadonlyArray<ComparisonChanged>
}): { readonly changed: ReadonlyArray<ComparisonChanged>; readonly answered: ReadonlyArray<Answered> } => {
  const changedRows = HashSet.fromIterable(A.map(input.changed, (row) => row.rowId))
  const now = A.map(input.questions, (question): Answered => {
    const found = HashSet.has(changedRows, question.rowId)
    const before = A.findFirst(input.earlier, (old) => sameQuestion(old.question, question))
    return Answered.make({
      question,
      changed: O.match(before, { onNone: () => found, onSome: (old) => old.changed && found })
    })
  })
  const kept = A.filter(input.earlier, (old) => !A.some(now, (answer) => sameQuestion(answer.question, old.question)))
  const standing = HashSet.fromIterable(
    A.map(
      A.filter(now, (answer) => answer.changed),
      (answer) => answer.question.rowId
    )
  )
  return {
    changed: A.filter(input.changed, (row) => HashSet.has(standing, row.rowId)),
    answered: [...kept, ...now]
  }
}

// Which columns a try was asked with: what every field reads, and every move that led there. Never the revisions, which
// a save on any row moves.
class ColumnsAsked extends S.Opaque<ColumnsAsked, { readonly brand: unique symbol }>()(
  S.Struct({
    reads: S.Int.pipe(S.Option, S.Array).annotateKey({
      description: "The column every field reads, in the fields' order"
    }),
    moves: S.Array(ColumnMove.mapFields(Struct.pick(["field", "was", "column"]))).annotateKey({
      description: "Every move that led there: the field, the column it read before and the one it reads now"
    })
  }).pipe($I.annotate("ColumnsAsked", { description: "The columns a try was asked with" }))
) {
  static readonly equivalence = S.toEquivalence(this)
}
declare namespace ColumnsAsked {
  export interface Encoded {
    readonly reads: ReadonlyArray<O.Option<number>>
    readonly moves: ReadonlyArray<{
      readonly field: Field.Encoded
      readonly was: ColumnMove.Encoded["was"]
      readonly column: ColumnMove.Encoded["column"]
    }>
  }
}

/**
 * Earlier tries and the columns their comparisons used.
 *
 * **Details**
 *
 * The tries all belong to one request.
 *
 * @see {@link HeldTries.Encoded} for the `columns` and `answered` fields
 * @category models
 */
export class HeldTries extends S.Opaque<HeldTries, { readonly brand: unique symbol }>()(
  S.Struct({
    columns: ColumnsAsked,
    answered: S.Array(Answered)
  }).pipe($I.annotate("HeldTries", { description: "Earlier tries and the columns their comparisons used." }))
) {}
export declare namespace HeldTries {
  /**
   * The `HeldTries` shape as it is encoded.
   *
   * @see {@link HeldTries} for the schema that checks the `columns` and `answered` fields
   * @category models
   */
  export interface Encoded {
    readonly columns: ColumnsAsked.Encoded
    readonly answered: ReadonlyArray<Answered.Encoded>
  }
}

/**
 * One try of a match, a save or a confirm, held to its earlier tries only while it is asked with the same columns. A
 * save on another row between two tries moves the draft's revision (and with it the revisions a match stamps its own
 * choice and move with) and no column: the earlier answers are kept. When another person's match moved a column between
 * two tries, a take-back may be that column's, which is never held down by an answer given before it: the tries start
 * afresh. Otherwise as `answeredAcrossTries`: an item, a created row or a suggestion changed between two tries never
 * adds a take-back.
 *
 * **Example** (Start the comparison again after another column match)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
 * import { StagedColumn } from "@inventory/catalog-contract/values/StagedColumn.value"
 * import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
 * import { ComparisonChanged, ComparisonQuestion } from "@inventory/catalog-domain/Import/Rematch.rules"
 * import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
 * import { heldToTries } from "@inventory/catalog-domain/Import/Rematch.rules"
 *
 * const head = StagedHead.make({
 *   fileName: "bolts.csv", kind: "Csv", sheet: O.none(), headerRowNumber: 1, notes: [],
 *   columns: [
 *     StagedColumn.make({ index: 0, letter: "A", label: "unit_cost" }),
 *     StagedColumn.make({ index: 1, letter: "B", label: "List price" })
 *   ]
 * })
 * const decision = RowDecision.fromFlags({ stored: "Replace" })
 * const question = ComparisonQuestion.make({
 *   rowId: "row-2", fields: [{ field: "unitCost", made: 1 }], decided: 2, asMade: decision, now: decision
 * })
 * const changed = [ComparisonChanged.make({ rowId: "row-2", field: "unitCost" })]
 * const first = heldToTries({ earlier: O.none(), head, choices: [], moves: [], questions: [question], changed: [] })
 * const choice = MappingChoice.make({ field: "unitCost", column: O.some(1), by: "Person", at: 3 })
 * const second = heldToTries({
 *   earlier: O.some(first.held), head, choices: [choice], moves: [], questions: [question], changed
 * })
 *
 * first.changed // => []
 * second.changed[0]?.field // => "unitCost"
 * ```
 *
 * @category getters
 */
export const heldToTries = (input: {
  readonly earlier: O.Option<HeldTries>
  readonly head: StagedHead
  readonly choices: ReadonlyArray<MappingChoice>
  readonly moves: ReadonlyArray<ColumnMove>
  readonly questions: ReadonlyArray<ComparisonQuestion>
  readonly changed: ReadonlyArray<ComparisonChanged>
}): { readonly changed: ReadonlyArray<ComparisonChanged>; readonly held: HeldTries } => {
  const columns = ColumnsAsked.make({
    reads: A.map(fields, columnsOf({ head: input.head, choices: input.choices })),
    moves: input.moves
  })
  const earlier = input.earlier.pipe(
    O.filter((held) => ColumnsAsked.equivalence(held.columns, columns)),
    O.match({ onNone: A.empty<Answered>, onSome: (held) => held.answered })
  )
  const kept = answeredAcrossTries({ earlier, questions: input.questions, changed: input.changed })
  return { changed: kept.changed, held: HeldTries.make({ columns, answered: kept.answered }) }
}

/**
 * The changed comparisons and what the review read.
 *
 * **Details**
 *
 * The review's answer to a match's question, and the stored items it was worked out from.
 *
 * @see {@link Compared.Encoded} for the `changed` and `read` fields
 * @category models
 */
export class Compared extends S.Opaque<Compared, { readonly brand: unique symbol }>()(
  S.Struct({
    changed: S.Array(ComparisonChanged),
    read: ItemsAsRead
  }).pipe($I.annotate("Compared", { description: "The changed comparisons and what the review read." }))
) {}
export declare namespace Compared {
  /**
   * The `Compared` shape as it is encoded.
   *
   * @see {@link Compared} for the schema that checks the `changed` and `read` fields
   * @category models
   */
  export interface Encoded {
    readonly changed: ReadonlyArray<ComparisonChanged.Encoded>
    readonly read: ItemsAsRead.Encoded
  }
}

/**
 * What a match asks the file's review, about the stored decisions it read: of the Replaces and Keep-storeds whose row
 * may compare otherwise with its stored item now that a field other than the SKU reads another column, the ones whose
 * comparison did change (`comparisonsChanged`), and the stored items the answer rests on. The store asks it inside its
 * write, of the choices and moves the match leaves, so the answer is about the decisions the match writes over.
 *
 * @category models
 */
export type CompareAtMatch = (asked: {
  readonly choices: ReadonlyArray<MappingChoice>
  readonly moves: ReadonlyArray<ColumnMove>
  readonly questions: ReadonlyArray<ComparisonQuestion>
}) => Effect.Effect<S.Struct.Type<typeof Compared.fields>, StorageUnavailable>

/**
 * A match that does not have the file's review at hand: no Replace is taken back for a column other than the SKU.
 *
 * @category constants
 */
export const noComparison: CompareAtMatch = () => Effect.succeed(Compared.make({ changed: [], read: noItemsRead }))

// A row id's place in the file, for a `RowId` ("row-8", "row-8.2"): its row's number, then its part, a row of one item
// (no part) before its row's second item.
const placeInFile = (rowId: RowId): ReadonlyArray<number> =>
  A.map(Str.split(".")(Str.substring("row-".length)(rowId)), Number)
const fileOrder: Order.Order<RowId> = Order.mapInput(A.makeOrder(Order.Number), placeInFile)
const kindOrder = TakenBackKind.literals

/**
 * What one match took back, as the view names it: one entry per field that reads another column since (or none) and
 * kind (fields in the item's order, kinds as the screen names them), each with the revision the match wrote, who
 * matched, the field they picked a column for (`matched`), whether the entry's field reads a column after it (`reads`,
 * worked out from what the match leaves: `plan.reads`), how many rows and the first `takenBackRowsNamed` of them in the
 * file's order, each with the revision its stored decision was saved at as the match read it (`savedAt`): which
 * decision the part was taken from. A taken-back key that is not a row id is not counted, and a field and kind left
 * with no row has no entry.
 *
 * **Example** (Name taken-back decisions in file order with their save revisions)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
 * import { takenBackOfMatch } from "@inventory/catalog-domain/Import/Rematch.rules"
 *
 * const take = (revision: number) => takenBackOfMatch({
 *   revision, by: "Ana", matched: "sku", reads: () => true, savedAt: { "row-4": 6, "row-9": 11 },
 *   notApplied: [
 *     StaleAccept.make({ rowId: "row-9", field: "sku", kind: "Stored" }),
 *     StaleAccept.make({ rowId: "row-4", field: "sku", kind: "Stored" })
 *   ]
 * })
 * const [entry] = take(13)
 * entry && A.map(entry.rows, String) // => ["row-4", "row-9"]
 * entry?.saved // => O.some({ "row-4": 6, "row-9": 11 })
 * entry?.revision // => 13
 * ```
 *
 * @category getters
 */
export const takenBackOfMatch = (input: {
  readonly revision: number
  readonly by: string
  readonly matched: Field
  readonly reads: (field: Field) => boolean
  readonly savedAt: R.ReadonlyRecord<string, number>
  readonly notApplied: ReadonlyArray<StaleAccept>
}): ReadonlyArray<MatchTakeBack> => {
  const groups = A.groupBy(input.notApplied, (taken) => `${taken.kind}:${taken.field}`)
  // In the item's order of fields, each field's kinds in their order: the order every screen names them in. A group of
  // a field the file has no such name for is no take-back anyone can be shown.
  return A.flatMap(fields, (field) =>
    A.flatMap(kindOrder, (kind) =>
      A.flatMap(A.fromOption(R.get(groups, `${kind}:${field}`)), (group): ReadonlyArray<MatchTakeBack> => {
        // Only rows the entry can name are counted, so `count` and `rows` always agree; a stored key that names no row
        // of a file is no row the screen can show.
        const rows = A.dedupe(
          A.filter(
            A.map(group, (taken) => taken.rowId),
            RowId.is
          )
        )
        const named = A.take(A.sort(rows, fileOrder), takenBackRowsNamed)
        return A.isReadonlyArrayEmpty(rows)
          ? []
          : [
              // Checked once as it is written (`toWrite`): each row named once, within the count, saved only for those.
              MatchTakeBack.make(
                MatchTakeBack.toWrite.make({
                  revision: input.revision,
                  by: input.by,
                  field,
                  matched: O.some(input.matched),
                  reads: O.some(input.reads(field)),
                  kind,
                  count: rows.length,
                  rows: named,
                  saved: O.some(
                    R.fromEntries(
                      A.filterMap(
                        named,
                        Filter.fromPredicateOption((rowId) =>
                          O.map(R.get(input.savedAt, rowId), (at) => [rowId, at] as const)
                        )
                      )
                    )
                  )
                })
              )
            ]
      })
    )
  )
}

const kindWords: R.ReadonlyRecord<TakenBackKind, readonly [string, string]> = {
  Accept: ["accepted proposal", "accepted proposals"],
  Stored: ["Replace or Keep-stored", "Replaces or Keep-storeds"],
  Twin: ["keep of one of two", "keeps of one of two"],
  Undo: ["undone fix", "undone fixes"]
}

/**
 * The words a match's audit line adds for what it took back: the rows counted by kind, over every field it moved;
 * empty when it took nothing back.
 *
 * **Example** (Name the types and counts of decisions a match took back)
 *
 * ```ts
 * import { takenBackWords } from "@inventory/catalog-domain/Import/Rematch.rules"
 *
 * takenBackWords([{ kind: "Stored", count: 2 }, { kind: "Twin", count: 1 }])
 * // => "; took back 2 Replaces or Keep-storeds, 1 keep of one of two"
 * ```
 *
 * @category formatting
 */
export const takenBackWords = (takeBacks: ReadonlyArray<Pick<MatchTakeBack, "kind" | "count">>): string => {
  const counted = A.filterMap(
    kindOrder,
    Filter.fromPredicateOption((kind) => {
      const count = A.reduce(
        A.filter(takeBacks, (entry) => entry.kind === kind),
        0,
        (total, entry) => total + entry.count
      )
      const [one, many] = kindWords[kind]
      return count === 0 ? O.none<string>() : O.some(`${count} ${count === 1 ? one : many}`)
    })
  )
  return A.isReadonlyArrayEmpty(counted) ? "" : `; took back ${A.join(counted, ", ")}`
}

/**
 * What a draft keeps of its matches' take-backs once one more match is written: every entry it had, then this
 * match's. None is let go while the import is open: a screen still holding the picture of an earlier revision is told
 * by that entry, however many matches came after it (the confirm lets them all go). It stays small without a cap: one
 * entry per match, field and kind, each naming at most `takenBackRowsNamed` rows.
 *
 * **Example** (Append a match’s take-backs after earlier matches)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { StaleAccept } from "@inventory/catalog-contract/Import/values/StaleAccept.value"
 * import { takenBackOfMatch } from "@inventory/catalog-domain/Import/Rematch.rules"
 * import { withTakeBacks } from "@inventory/catalog-domain/Import/Rematch.rules"
 *
 * const take = (revision: number) => takenBackOfMatch({
 *   revision, by: "Ana", matched: "sku", reads: () => true, savedAt: { "row-4": 6, "row-9": 11 },
 *   notApplied: [
 *     StaleAccept.make({ rowId: "row-9", field: "sku", kind: "Stored" }),
 *     StaleAccept.make({ rowId: "row-4", field: "sku", kind: "Stored" })
 *   ]
 * })
 * A.map(withTakeBacks({ kept: take(12), added: take(13) }), (entry) => entry.revision)
 * // => [12, 13]
 * ```
 *
 * @category combinators
 */
export const withTakeBacks = (input: {
  readonly kept: ReadonlyArray<MatchTakeBack>
  readonly added: ReadonlyArray<MatchTakeBack>
}): ReadonlyArray<MatchTakeBack> => [...input.kept, ...input.added]

/** What one match writes: its revision, the columns and moves after it, the decisions it rewrites and takes back. */
type MatchPlan = {
  readonly at: number
  readonly choices: ReadonlyArray<MappingChoice>
  readonly moves: ReadonlyArray<ColumnMove>
  readonly rewrites: R.ReadonlyRecord<string, RowDecision>
  readonly notApplied: ReadonlyArray<StaleAccept>
  readonly reads: (moved: Field) => boolean
  readonly read: O.Option<ItemsAsRead>
}

/**
 * One match worked out from a draft as it is stored: the choices it leaves, the moves it adds, and the stored decisions
 * it takes back, each judged as made on the revision before the match: the rows whose decision changes (`rewrites`), and
 * what was taken back by row, field and kind (`notApplied`). `reads` says whether a field reads a column after it.
 * `read` is the stored items the file's review answered from, when it was asked. `savedAt` is the revision each stored
 * decision was saved at, which tells one decided again between two tries from one that stood. Both stores write exactly
 * this, in one atomic write.
 *
 * **Details**
 *
 * The field's new choice is stamped `at`, the revision the match moves the draft to, when the field reads another
 * column by it. A person picking the column the field already reads (by its heading, or by an earlier pick) changes no
 * column: the choice keeps the stamp it had (0 when a heading read it), no move is added, and nothing is taken back,
 * now or at a later save or confirm of a decision made before.
 *
 * A stored Replace or Keep-stored on a field matched before moves were kept (`matchedUnkept`) was never judged against
 * that match, and which column it was made on is not stored: the first match that moves the field again takes it back
 * as not known and names it, one made after the old match and unchanged by this one too. From then on the field's moves
 * are kept.
 *
 * @category programs
 */
export const planMatch = Effect.fnUntraced(function* (input: {
  readonly head: StagedHead
  readonly choices: ReadonlyArray<MappingChoice>
  readonly moves: ReadonlyArray<ColumnMove>
  readonly decisions: SavedDecisions
  readonly savedAt: R.ReadonlyRecord<string, number>
  readonly choice: { readonly field: Field; readonly column: O.Option<number> }
  readonly revision: number
  readonly compare: CompareAtMatch
}): Effect.fn.Return<MatchPlan, StorageUnavailable> {
  const { field, column } = input.choice
  const at = input.revision + 1
  const leaving = (stamp: number): ReadonlyArray<MappingChoice> => [
    ...A.filter(input.choices, (old) => old.field !== field),
    MappingChoice.make({ field, column, by: "Person", at: stamp })
  ]
  const added = movesOfMatch({ head: input.head, before: input.choices, after: leaving(at), kept: input.moves, at })
  const stamp = A.some(added, (move) => move.field === field)
    ? at
    : O.match(
        A.findFirst(input.choices, (old) => old.field === field),
        { onNone: () => stagedRevision, onSome: (old) => old.at }
      )
  const choices = leaving(stamp)
  const moves = [...input.moves, ...added]
  const madeOn = R.map(input.decisions, () => input.revision)
  const unkept = matchedUnkept(input)
  const questions = A.map(comparisonQuestions({ choices, moves, madeOn, set: input.decisions }), (question) =>
    ComparisonQuestion.make(
      Struct.assign(question, {
        decided: savedAtOf(input.savedAt, question.rowId),
        // Looked up on the revision before the match that kept no move, when one did not: that column is not known.
        fields: A.map(question.fields, (asked) =>
          O.match(unkept(asked.field), {
            onNone: () => asked,
            onSome: (knownFrom) => ({ ...asked, made: knownFrom - 1 })
          })
        )
      })
    )
  )
  const compared: O.Option<Compared> = A.isReadonlyArrayEmpty(questions)
    ? O.none()
    : yield* Effect.map(input.compare({ choices, moves, questions }), (answer) => O.some(Compared.make(answer)))
  const changed = O.match(compared, { onNone: A.empty, onSome: (answer) => answer.changed })
  const { applied, notApplied } = withoutStaleDecisions({ choices, moves, madeOn, set: input.decisions, changed })
  const rewrites = R.filter(
    applied,
    (decision, rowId) => !O.exists(R.get(input.decisions, rowId), (old) => sameDecision(old, decision))
  )
  const columnNow = columnsOf({ head: input.head, choices })
  const reads = (moved: Field): boolean => O.isSome(columnNow(moved))
  return { at, choices, moves, rewrites, notApplied, reads, read: O.map(compared, (answer) => answer.read) }
})
