/**
 * How one choice made on a device becomes a command for the shared import. Each is worked out from a read of the
 * import that holds the outcome of the choice before it, and is saved before it is sent.
 *
 * **Details**
 *
 * A choice the import already reads is sent too, for only the import can say that it still reads so, and it records
 * nothing then. One whose place in the import a colleague changed is held on the device until the person has seen that
 * change and chosen. One made before a confirm is dropped.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { RowDecision } from "@inventory/catalog-contract/Import/values/RowDecision.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"

import type { WholeReview } from "../Draft/WholeReview.rules.ts"
import { DraftStanding } from "../Draft/values/DraftStanding.value.ts"
import type { ImportReviewRead } from "../Draft/values/ImportReviewRead.value.ts"
import type * as MatchColumn from "../Import/commands/MatchColumn.command.ts"
import { ColumnsText, FieldColumns } from "../Import/values/FieldColumns.value.ts"
import { applyPatch } from "../Review/ReviewFold.rules.ts"
import * as DecideRow from "../Review/commands/DecideRow.command.ts"
import { ActionNotice, ActionNoticeText } from "../Review/values/ActionNotice.value.ts"
import type { Patch } from "../Review/values/Patch.value.ts"
import { FlagsText } from "../values/FlagsText.value.ts"
import { allowedOf, openingOf } from "./ChoiceDelivery.rules.ts"
import { columnPick, columnsPicked } from "./ColumnPick.rules.ts"
import { matchingOf, rowBasis } from "./ReviewBasis.rules.ts"
import {
  cellReads,
  columnGivenBy,
  columnsHold,
  columnsNow,
  decisionOf,
  fieldNamed,
  lostHold,
  rowShown,
  unseenOnRow
} from "./UnseenChange.rules.ts"
import { ChoiceBuild } from "./values/ChoiceBuild.value.ts"
import { ChoiceHold, HoldReason, ShownImport } from "./values/ChoiceHold.value.ts"
import { SendAnswer } from "./values/SendAnswer.value.ts"
import type { SharedDraft } from "./values/SharedDraft.value.ts"

const held = (hold: ChoiceHold): ChoiceBuild => ChoiceBuild.cases.Held.make({ hold })

/**
 * The hold of any choice on an import that takes none, or none while the import is open.
 *
 * @category getters
 */
const closedHold = ({ place: { standing } }: ImportReviewRead): O.Option<ChoiceHold> =>
  DraftStanding.is.Open(standing)
    ? O.none()
    : O.some(ChoiceHold.make({ shown: O.none(), why: HoldReason.cases.ImportClosed.make({ standing }) }))

/**
 * What becomes of any choice on an import that takes none, or none while the import takes this draft's.
 *
 * **Details**
 *
 * An import that is confirmed holds the choice. One that was opened again since the choice was made drops it.
 *
 * @category getters
 */
export const notTakenBuild = (input: {
  readonly draft: SharedDraft
  readonly id: string
  readonly read: ImportReviewRead
}): O.Option<ChoiceBuild> => {
  const { read } = input
  const { opening } = read
  const isPast = O.exists(openingOf(input), (made) => opening > made)
  return closedHold(read).pipe(
    O.map(held),
    O.orElse(() => (isPast ? O.some(ChoiceBuild.cases.Dropped.make({ opening })) : O.none()))
  )
}

/**
 * The command for a column picked on the device, why the choice waits, or that a confirm dropped it.
 *
 * **Details**
 *
 * `device` is what every field read on the device just before the pick. The match sends every field's column, so a
 * colleague's match of any other field holds it too. The match carries the choice's id as its step, by which it can be
 * withdrawn. A pick the import already reads changes none, so it is sent
 * without a hold, and the import checks it and records nothing.
 *
 * @category constructors
 */
export const matchBuild = Effect.fnUntraced(function* (input: {
  readonly draft: SharedDraft
  readonly id: Uuid
  readonly read: WholeReview
  readonly importId: ImportId
  readonly table: StagedTable
  readonly choice: Pick<MappingChoice, "field" | "column">
  readonly device: FieldColumns
}): Effect.fn.Return<ChoiceBuild, S.SchemaError> {
  const { draft, id, read, importId, table, device } = input
  const { field, column } = input.choice
  const notTaken = notTakenBuild(input)
  if (O.isSome(notTaken)) return notTaken.value
  const at = columnsNow(read)
  const head = StagedHead.make(table)
  const columns = columnsPicked({ at, head, field, column })
  const against = { draft, read, allowed: allowedOf(input), field, mine: column }
  const hold = FieldColumns.equivalence(at.columns, columns)
    ? O.none()
    : O.orElse(columnsHold({ ...against, device, columnCount: head.columns.length }), () =>
        lostHold({ ...against, table, columns })
      )
  if (O.isSome(hold)) return held(hold.value)
  const command = yield* columnPick({ importId, opening: read.opening, at, head, field, column, step: O.some(id) })
  return ChoiceBuild.cases.Ready.make({ command })
})

/** A value typed into one cell. */
type Edit = Extract<Patch, { readonly kind: "Edit" }>

/** What a decision on one row is written from. `step` is the id the import records it under. */
interface OnRow {
  readonly read: ImportReviewRead
  readonly importId: ImportId
  readonly step: Uuid
  readonly row: RowId
}

/**
 * The command that gives a row a whole decision, made on what the import holds for the row now.
 *
 * **Details**
 *
 * With the decision the row already has, the import checks that it still has it and records nothing.
 *
 * @category constructors
 */
export const decideCommand = Effect.fnUntraced(function* (
  input: OnRow & { readonly decision: RowDecision }
): Effect.fn.Return<DecideRow.Command, S.SchemaError> {
  const { read, importId, step, row, decision } = input
  const flags = yield* FlagsText.encodeEffect(decision)
  const notice = yield* ActionNoticeText.decodeEffect(ActionNotice.cases.ActionChanged.make({}))
  return yield* DecideRow.Command.makeEffect({
    importId,
    row,
    step,
    label: "Value changed",
    notice,
    ...rowBasis({ read, row, decision }),
    flags
  }).pipe(Effect.mapError((issue) => new S.SchemaError(issue)))
})

/** A row's decision with one typed value laid over it, and whether that leaves it exactly as it is. */
const laidOver = (input: Pick<OnRow, "read" | "row"> & { readonly patch: Edit }) => {
  const before = decisionOf(input)
  const decision = applyPatch(before, input.patch)
  return { decision, isSame: O.exists(before, (one) => RowDecision.equivalence(one, decision)) }
}

/**
 * The decision that lays one typed value over what the import holds for a row now.
 *
 * @category constructors
 */
export const editCommand = (input: OnRow & { readonly patch: Edit }): Effect.Effect<DecideRow.Command, S.SchemaError> =>
  decideCommand({ ...input, decision: laidOver(input).decision })

/**
 * Whether the import is certain to record nothing when a row is given the decision it already has.
 *
 * **Details**
 *
 * The same decision made again after a new match is a change of its own, recorded by whoever sent it. A colleague's
 * decision would then read as this draft's, and the next choice on the row would pass over it without a word. For a
 * row in a group the import compares with what the groups decided, also where a later match took a part of that out of
 * force. The decision the row reads then differs from the groups' and is recorded.
 *
 * @category predicates
 */
export const recordsNothing = (input: Pick<OnRow, "read" | "row"> & { readonly decision: RowDecision }): boolean => {
  const { read, row } = input
  const { covered, asItReads } = rowBasis(input)
  if (covered) return asItReads
  return O.match(R.get(read.own, row), {
    onNone: () => true,
    onSome: ({ madeOn }) => madeOn === matchingOf(read)
  })
}

/** Whether the row's decision holds a value typed in the column. Whose it is, the review does not say. */
const isTyped = ({ read, row, column }: Pick<OnRow, "read" | "row"> & { readonly column: string }): boolean =>
  O.exists(decisionOf({ read, row }), ({ edits }) => R.has(edits, column))

/**
 * The hold of a value that goes to one cell, or none.
 *
 * **Details**
 *
 * `mine` is what the person wants the cell to read, `reads` what it reads now, and `isMoved` whether that is news to
 * them. A cell that already reads what the person wants is no news, whoever made it so, but a colleague's own unseen
 * decision on the row still is. A row the review no longer lists has no cell to write to, so nothing lets the value
 * pass there. Whoever moved the column is named only while the cell reads that column. A decision names its last author
 * alone, who may have found the typed value there, so nobody is named for one.
 *
 * @category getters
 */
export const rowHold = (input: {
  readonly draft: SharedDraft
  readonly id: string
  readonly read: ImportReviewRead
  readonly table: StagedTable
  readonly row: RowId
  readonly column: string
  readonly mine: string
  readonly reads: O.Option<string>
  readonly isMoved: boolean
}): O.Option<ChoiceHold> => {
  const { draft, read, table, row, column, mine, reads } = input
  const columnCount = table.columns.length
  const cellChanged = HoldReason.cases.CellChanged.make({
    mine,
    reads,
    by: isTyped(input)
      ? O.none()
      : O.flatMap(fieldNamed(column), (field) => columnGivenBy({ draft, read, field, columnCount }))
  })
  const isNews = input.isMoved && !O.contains(reads, mine)
  if (O.isNone(reads)) return O.some(ChoiceHold.make({ shown: O.none(), why: cellChanged }))
  const now = rowShown({ read, row, reads })
  if (O.exists(allowedOf(input), (seen) => ShownImport.equivalence(seen, now))) return O.none()
  const why = O.match(unseenOnRow({ draft, read, shown: now }), {
    onNone: (): O.Option<HoldReason> => (isNews ? O.some(cellChanged) : O.none()),
    onSome: ({ by }) => O.some(HoldReason.cases.RowDecided.make({ mine, reads, by, decision: decisionOf(input) }))
  })
  return O.map(why, (reason) => ChoiceHold.make({ shown: O.some(now), why: reason }))
}

/**
 * The command for a value typed on the device, why the choice waits, or that a confirm dropped it.
 *
 * **Details**
 *
 * The command carries the row's whole decision, so it builds on what the import holds for the row now. A colleague's
 * decision on any cell of the row holds it until the person was shown that decision. `observed` is what the cell read
 * on the device before the value was typed. `step` is the choice's id in the draft, which names it when it is
 * withdrawn. A value that leaves the row's decision as it is goes without a hold only where the import records nothing
 * for it. After a new match it would record a colleague's decision as this draft's, and a group may have decided since.
 *
 * **Gotchas**
 *
 * The cell is compared as the whole review shows it, so one build reviews the whole table.
 *
 * @category constructors
 */
export const editBuild = Effect.fnUntraced(function* (input: {
  readonly draft: SharedDraft
  readonly step: Uuid
  readonly read: WholeReview
  readonly importId: ImportId
  readonly table: StagedTable
  readonly row: RowId
  readonly patch: Edit
  readonly observed: string
}): Effect.fn.Return<ChoiceBuild, S.SchemaError> {
  const { step, read, row, patch, observed } = input
  const { column, value: mine } = patch
  const notTaken = notTakenBuild({ ...input, id: step })
  if (O.isSome(notTaken)) return notTaken.value
  const reads = cellReads({ ...input, column })
  const { decidedAt, groupedAt } = rowShown({ read, row, reads })
  const { decision, isSame } = laidOver(input)
  const isAsDecided = isSame && groupedAt < decidedAt && recordsNothing({ read, row, decision })
  const hold = isAsDecided
    ? O.none()
    : rowHold({ ...input, id: step, column, mine, reads, isMoved: !O.contains(reads, observed) })
  if (O.isSome(hold)) return held(hold.value)
  return ChoiceBuild.cases.Ready.make({ command: yield* editCommand(input) })
})

/**
 * What an accepted match is answered as, from a read of the import made after it: the change that recorded it, or 0
 * when the import already read that way.
 *
 * **When to use**
 *
 * Use it in the adapter that sends a match, whose receipt names no change.
 *
 * @category getters
 */
export const matchRecorded = Effect.fnUntraced(function* (input: {
  readonly read: Pick<ImportReviewRead, "columnsAt">
  readonly command: MatchColumn.Command
}): Effect.fn.Return<SendAnswer, S.SchemaError> {
  const { read, command } = input
  const next = A.findFirst(read.columnsAt, ({ matching }) => matching === command.saw + 1)
  const text = yield* next.pipe(
    O.map(({ columns }) => ColumnsText.encodeEffect(columns)),
    Effect.transposeOption
  )
  const recorded = O.filter(next, () => O.contains(text, command.columns))
  return SendAnswer.cases.Recorded.make(R.getSomes({ change: O.map(recorded, ({ change }) => change) }))
})
