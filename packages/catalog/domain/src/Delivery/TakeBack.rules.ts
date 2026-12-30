/**
 * How a choice the shared import recorded is taken back, when the person's Undo reached the import too late to stop
 * it. The command is worked out from a read of the import and is saved before it is sent, as a choice's own is.
 *
 * **Details**
 *
 * A take-back is held behind a colleague's change as a choice is. It is settled without a send only when the import
 * took that very change back. One that would leave the import as it is, is sent and records nothing.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import { decisionOfRow } from "@inventory/catalog-contract/Import/values/SavedDecisions.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import type { Field } from "@inventory/catalog-contract/values/Field.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"

import type { ImportReviewRead } from "../Draft/values/ImportReviewRead.value.ts"
import type { UndoLevel } from "../Draft/values/UndoLevel.value.ts"
import { sameColumn } from "../Import/Rematch.rules.ts"
import * as MatchColumn from "../Import/commands/MatchColumn.command.ts"
import { ColumnsText, FieldColumns, columnRead } from "../Import/values/FieldColumns.value.ts"
import * as UndoRowStep from "../Review/commands/UndoRowStep.command.ts"
import type { Patch } from "../Review/values/Patch.value.ts"
import { decideCommand, editCommand, notTakenBuild, recordsNothing, rowHold } from "./ChoiceCommand.rules.ts"
import { allowedOf, refusalOf } from "./ChoiceDelivery.rules.ts"
import { columnsPicked } from "./ColumnPick.rules.ts"
import { coveredAfter, matchingOf, undoneAt } from "./ReviewBasis.rules.ts"
import {
  cellReads,
  columnsBefore,
  columnsHold,
  columnsNow,
  fieldNamed,
  lostHold,
  rowShown
} from "./UnseenChange.rules.ts"
import { ChoiceBuild } from "./values/ChoiceBuild.value.ts"
import { ChoiceHold, HoldReason, ShownImport } from "./values/ChoiceHold.value.ts"
import { ChoiceRefusal } from "./values/ChoiceRefusal.value.ts"
import type { SharedDraft } from "./values/SharedDraft.value.ts"

const held = (hold: ChoiceHold): ChoiceBuild => ChoiceBuild.cases.Held.make({ hold })

/** What every take-back is worked out from. `change` is the one that recorded the choice. */
interface TakeBackOf {
  readonly draft: SharedDraft
  readonly id: Uuid
  readonly read: ImportReviewRead
  readonly importId: ImportId
  readonly table: StagedTable
  readonly change: number
}

/**
 * The command that takes a recorded column match back, why it waits, or that a confirm dropped it.
 *
 * **Details**
 *
 * While the match is the import's last one, every column goes back to what it was before. After a colleague's match
 * the person is shown that one first, and then only the field of the choice goes back. Columns that read so already
 * are sent without a hold, and the import checks them and records nothing.
 *
 * @category constructors
 */
export const matchTakeBack = Effect.fnUntraced(function* (
  input: TakeBackOf & { readonly choice: Pick<MappingChoice, "field" | "column">; readonly step: Uuid }
): Effect.fn.Return<ChoiceBuild, S.SchemaError> {
  const { draft, read, importId, table, change, step } = input
  const { field } = input.choice
  const notTaken = notTakenBuild(input)
  if (O.isSome(notTaken)) return notTaken.value
  const head = StagedHead.make(table)
  const columnCount = head.columns.length
  const at = columnsNow(read)
  const before = columnsBefore({ read, change }).columns
  const column = columnRead(before, { field, columnCount })
  const columns = at.change === change ? before : columnsPicked({ at, head, field, column })
  const against = { draft, read, allowed: allowedOf(input), field, mine: column }
  const device = columnsBefore({ read, change: change + 1 }).columns
  const hold = FieldColumns.equivalence(at.columns, columns)
    ? O.none()
    : O.orElse(columnsHold({ ...against, device, columnCount }), () => lostHold({ ...against, table, columns }))
  if (O.isSome(hold)) return held(hold.value)
  const text = yield* ColumnsText.encodeEffect(columns)
  const { opening } = read
  const command = MatchColumn.Command.make({ importId, columns: text, saw: at.matching, opening, step: O.some(step) })
  return ChoiceBuild.cases.Ready.make({ command })
})

/** What the take-back of a recorded value is worked out from: where it was typed and what the cell read before. */
interface ValueTakeBack extends TakeBackOf {
  readonly row: RowId
  readonly patch: Extract<Patch, { readonly kind: "Edit" }>
  readonly observed: string
  readonly step: Uuid
  readonly under: O.Option<UndoLevel>
}

/** Whether the field reads another column now than when a change was recorded. */
const isRematched = (input: TakeBackOf & { readonly column: string }): boolean => {
  const { read, change, table, column } = input
  const columnCount = table.columns.length
  const of = (field: Field) => ({
    then: columnRead(columnsBefore({ read, change: change + 1 }).columns, { field, columnCount }),
    now: columnRead(columnsNow(read).columns, { field, columnCount })
  })
  return O.exists(fieldNamed(column), (field) => !sameColumn(of(field).then, of(field).now))
}

/** Whether a refused undo is refused each time, for what the import has kept of the row never comes back. */
const isLasting = (reason: ChoiceRefusal): boolean =>
  ChoiceRefusal.isAnyOf(["NotYourStep", "DecidedBeforeTheConfirm", "HistoryEnds", "NotWhatWasUnder"])(reason)

/** The command that puts back what was under the choice, while the import can do that. */
const undoCommand = Effect.fnUntraced(function* (
  input: ValueTakeBack
): Effect.fn.Return<O.Option<UndoRowStep.Command>, S.SchemaError> {
  const { read, importId, row, step, change, under } = input
  const isRefused = O.exists(refusalOf(input), isLasting)
  if (coveredAfter(read, row, change) || isRefused || O.isNone(under)) return O.none()
  const { next, below } = under.value
  return yield* UndoRowStep.Command.makeEffect({
    importId,
    row,
    undo: change,
    step,
    sawGroup: read.lastGroup,
    covered: false,
    madeOn: matchingOf(read),
    sawUndone: undoneAt(read, row),
    opening: read.opening,
    next,
    below
  }).pipe(
    Effect.mapError((issue) => new S.SchemaError(issue)),
    Effect.asSome
  )
})

/**
 * What becomes of a value still to be taken back. A colleague's change holds it first. Without one the import puts back
 * what was under the choice, or the person is shown that it cannot and which value the cell would read instead.
 */
const restoreBuild = Effect.fnUntraced(function* (
  input: ValueTakeBack & { readonly reads: O.Option<string>; readonly isMoved: boolean }
): Effect.fn.Return<ChoiceBuild, S.SchemaError> {
  const { read, row, patch, observed, reads } = input
  const hold = rowHold({ ...input, column: patch.column, mine: observed })
  if (O.isSome(hold)) return held(hold.value)
  const shown = rowShown({ read, row, reads })
  // The person was shown the earlier value and let it pass, so that value is written and no other.
  if (O.exists(allowedOf(input), (seen) => ShownImport.equivalence(seen, shown))) {
    const command = yield* editCommand({ ...input, patch: { ...patch, value: observed } })
    return ChoiceBuild.cases.Ready.make({ command })
  }
  const undo = yield* undoCommand(input)
  if (O.isSome(undo)) return ChoiceBuild.cases.Ready.make({ command: undo.value })
  const reason = O.filter(refusalOf(input), isLasting)
  const why = HoldReason.cases.ValueNotPutBack.make({ mine: observed, reads, reason })
  return held(ChoiceHold.make({ shown: O.some(shown), why }))
})

/**
 * The command that leaves a row as it is, by which the import checks that nothing of the choice is left there. Where
 * the import would record the row's decision anew, a colleague's has to be shown first.
 */
const unchangedBuild = Effect.fnUntraced(function* (
  input: ValueTakeBack & { readonly reads: O.Option<string> }
): Effect.fn.Return<ChoiceBuild, S.SchemaError> {
  const { patch, observed } = input
  const decisions = R.fromIterableWith(input.read.decisions, (of) => [of.row, of.decision])
  const decision = decisionOfRow(decisions, input.row)
  const hold = recordsNothing({ ...input, decision })
    ? O.none()
    : rowHold({ ...input, column: patch.column, mine: observed, isMoved: false })
  if (O.isSome(hold)) return held(hold.value)
  return ChoiceBuild.cases.Ready.make({ command: yield* decideCommand({ ...input, decision }) })
})

/** Whether the choice is still the row's own decision in the import. */
const isRowsOwn = ({ read, row, change }: ValueTakeBack): boolean =>
  O.exists(R.get(read.own, row), (own) => own.change === change)

/** How the take-back ends without a command: the import took the choice back, is closed, or was confirmed since. */
const endedBuild = (input: ValueTakeBack): O.Option<ChoiceBuild> => {
  const { read, row, change } = input
  const isUndone = !isRowsOwn(input) && undoneAt(read, row) === change
  return isUndone ? O.some(ChoiceBuild.cases.AlreadySo.make({})) : notTakenBuild(input)
}

/**
 * The command that takes a recorded value back, that the import took it back already, why it waits, or that a confirm
 * dropped it.
 *
 * **Details**
 *
 * While the choice is the row's decision, the import puts back what was under it, which `under` brings. Where it
 * cannot, or a colleague changed the row, the person is shown the cell's earlier value first, and that value is laid
 * over what the row holds once they chose it. `step` names the take-back in the import's history. A choice the import
 * took back before a confirm is settled as taken back, also while the import is closed. Held or dropped, it would read
 * as one that is still there.
 *
 * @category constructors
 */
export const editTakeBack = Effect.fnUntraced(function* (
  input: ValueTakeBack
): Effect.fn.Return<ChoiceBuild, S.SchemaError> {
  const { patch, observed } = input
  const { column } = patch
  const ended = endedBuild(input)
  if (O.isSome(ended)) return ended.value
  const isCurrent = isRowsOwn(input)
  const reads = cellReads({ ...input, column })
  if (!isCurrent && O.contains(reads, observed)) return yield* unchangedBuild({ ...input, reads })
  const isMoved = !isCurrent || isRematched({ ...input, column })
  return yield* restoreBuild({ ...input, reads, isMoved })
})
