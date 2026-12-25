/**
 * Which decisions a re-match of a column takes back. The model's reader is `outOfForce`: from the columns at each
 * matching (`columnsAtOf`, folded from the import's events) and every decision with the matching it was made on, the
 * parts each match put out of force and what each row then reads as. The screen and the projection that writes the
 * decisions both call it; it asks `review` whether a comparison changed, and judges no row itself.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import { matchedColumn } from "@inventory/catalog-contract/Import/values/ColumnMatch.value"
import { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { MatchTakeBack } from "@inventory/catalog-contract/Import/values/MatchTakeBack.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import { RowPlace, hasKeep } from "@inventory/catalog-contract/Import/values/RowPlace.value"
import type { SavedDecisions } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import { StoredChoice } from "@inventory/catalog-contract/Import/values/StoredChoice.value"
import { TakenBackKind } from "@inventory/catalog-contract/Import/values/TakenBackKind.value"
import { skuKey } from "@inventory/catalog-contract/Item/SkuKey.rules"
import type { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { Suggestion } from "@inventory/catalog-contract/Suggestion/values/Suggestion.value"
import { Field } from "@inventory/catalog-contract/values/Field.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"

import { matchColumns } from "../Review/Mapping.rules.ts"
import type { ItemsOfRow } from "../Review/Review.rules.ts"
import { StoredDifference } from "../Review/Review.rules.ts"
import { carryDecisions, readsAsItem, review, ruleFixes } from "../Review/Review.rules.ts"
import { applyPatch } from "../Review/ReviewFold.rules.ts"
import { Patch as GroupPatch } from "../Review/values/Patch.value.ts"
import { ImportEvent } from "./events/ImportEvent.union.ts"
import type { ColumnsAt } from "./values/ColumnsAt.value.ts"
import { MatchingColumns } from "./values/ColumnsAt.value.ts"
import type { GroupMade, OwnMade } from "./values/DecisionsMade.value.ts"
import { DecisionsMade } from "./values/DecisionsMade.value.ts"
import { ColumnsText, columnRead } from "./values/FieldColumns.value.ts"
import { ItemsAsRead } from "./values/ItemsAsRead.value.ts"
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

/** Where a row whose kept twin was taken back stands: left out still, no longer as kept, or open again. */
const placeOfTwin = (place: RowDecision["place"]): RowDecision["place"] =>
  RowPlace.guards.LeftOut(place) ? RowPlace.cases.LeftOut.make({ wasKept: false }) : RowPlace.cases.Open.make({})

// One part of a decision a match took back: the field it is named by, and what kind of part it was.
type TakenPart = { readonly field: string; readonly kind: TakenBackKind }

// One row's own decision judged by the columns a match moved (`stale`): what of it stands, and what was taken back, in
// the order the screen names them.
const judgeRow = (input: {
  readonly decision: RowDecision
  readonly stale: (field: string) => boolean
}): { readonly decision: RowDecision; readonly taken: ReadonlyArray<TakenPart> } => {
  const { decision, stale } = input
  const skuMoved = stale("sku")
  const stored = skuMoved && !StoredChoice.guards.Undecided(decision.stored)
  const twin = skuMoved && hasKeep(decision)
  const taken: ReadonlyArray<TakenPart> = [
    ...A.map(A.filter(decision.accepted, stale), (field) => ({ field, kind: "Accept" as const })),
    ...A.map(A.filter(decision.reverted, stale), (field) => ({ field, kind: "Undo" as const })),
    ...(stored ? [{ field: "sku", kind: "Stored" as const }] : []),
    ...(twin ? [{ field: "sku", kind: "Twin" as const }] : [])
  ]
  return {
    decision: Struct.assign(decision, {
      accepted: A.filter(decision.accepted, (field) => !stale(field)),
      reverted: A.filter(decision.reverted, (field) => !stale(field)),
      stored: stored ? StoredChoice.cases.Undecided.make({}) : decision.stored,
      place: twin ? placeOfTwin(decision.place) : decision.place
    }),
    taken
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

// One question about a row whose decisions hold a Replace or a Keep-stored when a match moved other fields than the
// SKU: does the row still compare with its stored item as it did? `asMade` is the row as its decisions read when the
// match landed; `now` is the same without the parts the match takes back in any case (accepts and undone fixes of a
// field it moved).
type ComparisonQuestion = { readonly rowId: string; readonly asMade: RowDecision; readonly now: RowDecision }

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

/** What a comparison with the stored items is worked out from: the file, and what the review reads beside it. */
type ComparedWith = {
  readonly table: StagedTable
  readonly storedItems: ReadonlyArray<ItemFields>
  readonly createdIds: ReadonlyArray<string>
  readonly suggestions: ReadonlyArray<Suggestion>
  readonly itemsOf: ItemsOfRow
}

// Every field on the column it reads under these columns, as a person's choice: what the review is asked with.
const choicesOf = (read: (field: Field) => O.Option<number>): ReadonlyArray<MappingChoice> =>
  A.map(fields, (field): MappingChoice => MappingChoice.make({ field, column: read(field), by: "Person", at: 0 }))

// The rows whose comparison with their stored item one match changed, and the field each is named by. A row is judged
// as a whole: how it compares (whether it reads as an item, and every difference with its stored text and file text)
// with every moved field on the column it read before the match and the decision as made, against how it compares now.
// A row that read on one side and not on the other changed, whatever its differences said. Judged field by field with
// the others already moved, a row two moves stopped reading would look unread on both sides of each. A changed row is
// named by the first moved field (in the item's order) whose own move, the others as they read now, changes the
// comparison; by the first moved field when none does alone.
const changedComparisons = (
  input: ComparedWith & {
    readonly was: (field: Field) => O.Option<number>
    readonly now: (field: Field) => O.Option<number>
    readonly moved: ReadonlyArray<Field>
    readonly questions: ReadonlyArray<ComparisonQuestion>
  }
): R.ReadonlyRecord<string, Field> => {
  if (A.isReadonlyArrayEmpty(input.questions)) return R.empty()
  // One review of the file, with the columns and the decisions it is asked with.
  const compared = (asked: {
    readonly read: (field: Field) => O.Option<number>
    readonly rows: ReadonlyArray<ComparisonQuestion>
    readonly decisionOf: (row: ComparisonQuestion) => RowDecision
  }): Compare => {
    const choices = choicesOf(asked.read)
    const decisions: SavedDecisions = R.fromIterableWith(
      asked.rows,
      (row) => [row.rowId, asked.decisionOf(row)] as const
    )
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
    // Keyed by plain text: a question names its row as the decisions do.
    const byId: R.ReadonlyRecord<string, (typeof reviewed.rows)[number]> = R.fromIterableBy(
      reviewed.rows,
      (row) => row.id
    )
    return (rowId) => O.map(R.get(byId, rowId), (row) => ({ reads: readsAsItem(row.values), stored: row.stored }))
  }
  const nowComparison = compared({ read: input.now, rows: input.questions, decisionOf: (row) => row.now })
  // Of these rows, the ones that compare otherwise than now with the fields in `back` on their column before the match.
  const otherwise = (asked: {
    readonly back: ReadonlyArray<Field>
    readonly rows: ReadonlyArray<ComparisonQuestion>
    readonly decisionOf: (row: ComparisonQuestion) => RowDecision
  }): ReadonlyArray<ComparisonQuestion> => {
    const before = compared({
      ...asked,
      read: (field) => (A.contains(asked.back, field) ? input.was(field) : input.now(field))
    })
    return A.filter(asked.rows, ({ rowId }) => !sameComparison(before(rowId), nowComparison(rowId)))
  }
  const changed = otherwise({ back: input.moved, rows: input.questions, decisionOf: (row) => row.asMade })
  // Only to name a row two or more fields moved under: the rows each of them changes alone.
  const alone =
    input.moved.length < 2 || A.isReadonlyArrayEmpty(changed)
      ? []
      : A.map(input.moved, (field) => {
          const rows = otherwise({ back: [field], rows: changed, decisionOf: beforeOnly(field) })
          return { field, rows: HashSet.fromIterable(A.map(rows, ({ rowId }) => rowId)) }
        })
  return R.fromEntries(
    A.filterMap(
      changed,
      Filter.fromPredicateOption(({ rowId }) =>
        A.findFirst(alone, ({ rows }) => HashSet.has(rows, rowId)).pipe(
          O.map(({ field }) => field),
          O.orElse(() => A.head(input.moved)),
          O.map((field) => [rowId, field] as const)
        )
      )
    )
  )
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
      O.map((own) => [own, judgeRow({ decision: own.decision, stale: isMoved })] as const)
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
                  (asMade, now) => ({ rowId, asMade, now })
                ),
                A.fromOption
              )
            : []
        )
  const changed = changedComparisons({ ...input, was, now, moved: others, questions })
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
 *   ("stored", that field), asked of the file's review: no row is judged here.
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

const kindOrder = TakenBackKind.literals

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
