/**
 * What of the shared import a choice made offline would change without the person having seen it. Such a choice is
 * held on the device and shown with both values, and never sent without a word.
 *
 * **Details**
 *
 * A change of the import was seen when a choice of this draft recorded it, or when the person was shown it and chose
 * their own value. Everything else counts as unseen, what the same person did in the shared review included.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"

import type { WholeReview } from "../Draft/WholeReview.rules.ts"
import type { ImportReviewRead } from "../Draft/values/ImportReviewRead.value.ts"
import { outOfForce, sameColumn } from "../Import/Rematch.rules.ts"
import { MatchingColumns } from "../Import/values/ColumnsAt.value.ts"
import { DecisionsMade } from "../Import/values/DecisionsMade.value.ts"
import { FieldColumns, columnRead, fieldColumnsOf } from "../Import/values/FieldColumns.value.ts"
import type { TakenBack } from "../Import/values/TakenBack.value.ts"
import { itemsOfRow, review } from "../Review/Review.rules.ts"
import { undoneAt } from "./ReviewBasis.rules.ts"
import { ChoiceDelivery } from "./values/ChoiceDelivery.value.ts"
import { ChoiceHold, HoldReason, ShownImport } from "./values/ChoiceHold.value.ts"
import type { SharedDraft } from "./values/SharedDraft.value.ts"

/** The last of some matchings. A read that lists no matching yet is on the columns as they were staged. */
const lastOf = (input: { readonly read: ImportReviewRead; readonly columnsAt: ReadonlyArray<MatchingColumns> }) => {
  const staged = MatchingColumns.make({ matching: 0, change: 0, columns: fieldColumnsOf(input.read.mapping) })
  return A.lastNonEmpty(A.prepend(input.columnsAt, staged))
}

/**
 * The columns the import reads now.
 *
 * @category getters
 */
export const columnsNow = (read: ImportReviewRead): MatchingColumns => lastOf({ read, columnsAt: read.columnsAt })

/**
 * The columns the import read just before a change.
 *
 * @category getters
 */
export const columnsBefore = (input: { readonly read: ImportReviewRead; readonly change: number }): MatchingColumns =>
  lastOf({ read: input.read, columnsAt: A.filter(input.read.columnsAt, ({ change }) => change < input.change) })

/** The changes this draft recorded. */
const recordedBy = (draft: SharedDraft): HashSet.HashSet<number> =>
  HashSet.fromIterable(
    A.flatMap(draft.choices, ({ delivery }): ReadonlyArray<number> => {
      if (ChoiceDelivery.guards.TakenBack(delivery)) {
        return delivery.undo.pipe(
          O.map(({ change }) => change),
          O.toArray
        )
      }
      if (ChoiceDelivery.guards.Dropped(delivery)) {
        return delivery.recorded.pipe(
          O.map(({ change }) => change),
          O.toArray
        )
      }
      return ChoiceDelivery.isAnyOf(["Accepted", "TakeBackOwed", "TakeBackSent"])(delivery) ? [delivery.change] : []
    })
  ).pipe(HashSet.remove(0))

/** The changes this draft took back. */
const takenBackBy = (draft: SharedDraft): HashSet.HashSet<number> =>
  HashSet.fromIterable(
    A.map(
      A.filter(
        A.map(draft.choices, ({ delivery }) => delivery),
        ChoiceDelivery.guards.TakenBack
      ),
      ({ change }) => change
    )
  ).pipe(HashSet.remove(0))

const nameAt = ({ read, change }: { readonly read: ImportReviewRead; readonly change: number }): O.Option<string> =>
  R.get(read.namesByChange, String(change))

/**
 * The field a column of the review is named by, or none for another name.
 *
 * @category getters
 */
export const fieldNamed = (column: string): O.Option<Field> => A.findFirst(fields, (field) => field === column)

/**
 * The decision the import holds for a row, or none.
 *
 * @category getters
 */
export const decisionOf = (input: { readonly read: ImportReviewRead; readonly row: string }): O.Option<RowDecision> =>
  O.map(
    A.findFirst(input.read.decisions, ({ row }) => row === input.row),
    ({ decision }) => decision
  )

/**
 * What one cell of the shared import reads now, or none when the review does not list the row.
 *
 * **Gotchas**
 *
 * The cell is read as the whole review shows it, so one call reviews the whole table.
 *
 * @category getters
 */
export const cellReads = (input: {
  readonly read: WholeReview
  readonly table: StagedTable
  readonly row: string
  readonly column: string
}): O.Option<string> => {
  const { read, table, row, column } = input
  const { choices, storedItems, takenKeys, createdIds, suggestions } = read
  const shown = review({
    formatters: englishReviewFormatters,
    table,
    choices,
    decisions: R.fromIterableWith(read.decisions, (held) => [held.row, held.decision]),
    storedItems,
    takenKeys,
    createdIds,
    suggestions,
    itemsOf: itemsOfRow
  })
  return O.all({
    field: fieldNamed(column),
    line: A.findFirst(shown.rows, ({ id }) => id === row)
  }).pipe(O.map(({ field, line }) => line.values[field]))
}

/**
 * What a person is shown of one row of the import, by the numbers that change with it.
 *
 * @category getters
 */
export const rowShown = (input: {
  readonly read: ImportReviewRead
  readonly row: string
  readonly reads: O.Option<string>
}): ShownImport => {
  const { read, row, reads } = input
  const over = A.filter(read.groups, ({ parts }) => A.some(parts, ({ rows }) => A.contains(rows, row)))
  return ShownImport.make({
    matching: columnsNow(read).change,
    undoneAt: undoneAt(read, row),
    groupedAt: A.reduce(over, 0, (newest, { change }) => Math.max(newest, change)),
    reads,
    ...R.getSomes({ decidedAt: O.map(R.get(read.own, row), ({ change }) => change) })
  })
}

/** Whose change the person has not seen, when the review says. */
interface Unseen {
  readonly by: O.Option<string>
}

/**
 * The newest change of a row, when it is not one of this draft's.
 *
 * **Details**
 *
 * Whatever came before a change of this draft was seen, for the choice would have been held behind it. That is why no
 * command goes out without a hold where it could record a colleague's decision again.
 *
 * @category getters
 */
export const unseenOnRow = (input: {
  readonly draft: SharedDraft
  readonly read: ImportReviewRead
  readonly shown: ShownImport
}): O.Option<Unseen> => {
  const { draft, read, shown } = input
  const newest = Math.max(shown.decidedAt, shown.undoneAt, shown.groupedAt)
  if (newest === 0) return O.none()
  // The review names the change an undo took back and not who took it back.
  if (newest === shown.undoneAt) return HashSet.has(takenBackBy(draft), newest) ? O.none() : O.some({ by: O.none() })
  return HashSet.has(recordedBy(draft), newest) ? O.none() : O.some({ by: nameAt({ read, change: newest }) })
}

/**
 * Who gave a field the column it reads in the import, or none when that was this draft, the file's own heading or
 * somebody the review does not name.
 *
 * **Details**
 *
 * The match that moved this field counts, and no later one that moved others: a person is never named for a column
 * somebody else changed.
 *
 * @category getters
 */
export const columnGivenBy = (input: {
  readonly draft: SharedDraft
  readonly read: ImportReviewRead
  readonly field: Field
  readonly columnCount: number
}): O.Option<string> => {
  const { draft, read, field, columnCount } = input
  const columnIn = ({ columns }: MatchingColumns) => columnRead(columns, { field, columnCount })
  const recorded = recordedBy(draft)
  const isMove = ([before, after]: readonly [MatchingColumns, MatchingColumns]) =>
    !sameColumn(columnIn(before), columnIn(after))
  return A.findLast(A.zip(read.columnsAt, A.drop(read.columnsAt, 1)), isMove).pipe(
    O.map(([, { change }]) => change),
    O.filter((change) => !HashSet.has(recorded, change)),
    O.flatMap((change) => nameAt({ read, change }))
  )
}

/** What a match has to know to tell what it would change unseen. */
interface MatchAgainst {
  readonly draft: SharedDraft
  readonly read: WholeReview
  readonly allowed: O.Option<ShownImport>
  /** The field the choice is about and the column it gives it. */
  readonly field: Field
  readonly mine: O.Option<number>
}

/**
 * The hold of a match made on other columns than the import reads, or none.
 *
 * @category getters
 */
export const columnsHold = (
  input: MatchAgainst & { readonly device: FieldColumns; readonly columnCount: number }
): O.Option<ChoiceHold> => {
  const { draft, read, allowed, field, mine, device, columnCount } = input
  const at = columnsNow(read)
  if (FieldColumns.equivalence(device, at.columns)) return O.none()
  if (O.exists(allowed, ({ matching }) => matching === at.change)) return O.none()
  if (HashSet.has(recordedBy(draft), at.change)) return O.none()
  const both = A.map(fields, (one) => ({
    field: one,
    device: columnRead(device, { field: one, columnCount }),
    shared: columnRead(at.columns, { field: one, columnCount }),
    by: columnGivenBy({ draft, read, field: one, columnCount })
  }))
  const moved = A.filter(both, (one) => !sameColumn(one.device, one.shared))
  return O.some(
    ChoiceHold.make({
      shown: O.some(ShownImport.make({ matching: at.change })),
      why: HoldReason.cases.ColumnsChanged.make({ field, mine, fields: moved })
    })
  )
}

/**
 * The hold of a match that would take back parts of decisions, or none.
 *
 * **Details**
 *
 * This draft records typed values, which no match takes back. A lost part is therefore somebody else's, also where a
 * value typed here recorded the row's whole decision again. Nobody is named for such a part.
 *
 * @category getters
 */
export const lostHold = (
  input: MatchAgainst & { readonly table: StagedTable; readonly columns: FieldColumns }
): O.Option<ChoiceHold> => {
  const { draft, read, allowed, field, mine, table, columns } = input
  const { storedItems, takenKeys, createdIds, suggestions } = read
  const at = columnsNow(read)
  const next = MatchingColumns.make({ matching: at.matching + 1, change: read.place.change + 1, columns })
  const { takenBack } = outOfForce({
    table,
    storedItems,
    takenKeys,
    createdIds,
    suggestions,
    itemsOf: itemsOfRow,
    columnsAt: A.append(A.isReadonlyArrayEmpty(read.columnsAt) ? [at] : read.columnsAt, next),
    made: DecisionsMade.make({
      own: R.map(read.own, ({ change, madeOn, decision }) => ({ change, madeOn, decision })),
      groups: A.map(read.groups, ({ change, madeOn, parts }) => ({ change, undoneAt: 0, madeOn, parts }))
    })
  })
  const recorded = recordedBy(draft)
  const changeOf = ({ rowId, group }: Pick<TakenBack, "rowId" | "group">): O.Option<number> =>
    O.orElse(group, () => O.map(R.get(read.own, rowId), ({ change }) => change))
  const parts = A.filterMap(
    takenBack,
    Filter.fromPredicateOption((part) =>
      changeOf(part).pipe(
        O.filter(() => part.matching === next.matching),
        O.map((change) => ({ part, change }))
      )
    )
  )
  if (!A.isReadonlyArrayNonEmpty(parts)) return O.none()
  const shown = ShownImport.make({ matching: at.change, lost: A.dedupe(A.map(parts, ({ change }) => change)) })
  if (O.exists(allowed, (seen) => ShownImport.equivalence(seen, shown))) return O.none()
  const rows = A.map(parts, ({ part, change }) => ({
    row: part.rowId,
    field: part.field,
    part: part.kind,
    by: HashSet.has(recorded, change) ? O.none() : nameAt({ read, change })
  }))
  return O.some(
    ChoiceHold.make({ shown: O.some(shown), why: HoldReason.cases.DecisionsLost.make({ field, mine, rows }) })
  )
}
