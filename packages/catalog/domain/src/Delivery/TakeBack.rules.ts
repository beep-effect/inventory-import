/**
 * How a choice the shared import recorded is taken back, when the person's Undo reached the import too late to stop
 * it. The command is worked out from a read of the import and is saved before it is sent, as a choice's own is.
 *
 * **Details**
 *
 * A take-back is held behind a colleague's change as a choice is, and is settled without a send when nothing of the
 * choice is left in the import.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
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
import { closedHold, editCommand, rowHold } from "./ChoiceCommand.rules.ts"
import { allowedOf, holdOf } from "./ChoiceDelivery.rules.ts"
import { columnsPicked } from "./ColumnPick.rules.ts"
import { coveredAfter, matchingOf, undoneAt } from "./ReviewBasis.rules.ts"
import { cellReads, columnsBefore, columnsHold, columnsNow, fieldNamed, lostHold } from "./UnseenChange.rules.ts"
import { ChoiceBuild } from "./values/ChoiceBuild.value.ts"
import type { ChoiceHold } from "./values/ChoiceHold.value.ts"
import { HoldReason } from "./values/ChoiceHold.value.ts"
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
 * The command that takes a recorded column match back, that nothing has to be sent, or why it waits.
 *
 * **Details**
 *
 * While the match is the import's last one, every column goes back to what it was before. After a colleague's match
 * the person is shown that one first, and then only the field of the choice goes back.
 *
 * @category constructors
 */
export const matchTakeBack = Effect.fnUntraced(function* (
  input: TakeBackOf & { readonly choice: Pick<MappingChoice, "field" | "column"> }
): Effect.fn.Return<ChoiceBuild, S.SchemaError> {
  const { draft, read, importId, table, change } = input
  const { field } = input.choice
  const closed = closedHold(read)
  if (O.isSome(closed)) return held(closed.value)
  const head = StagedHead.make(table)
  const columnCount = head.columns.length
  const at = columnsNow(read)
  const before = columnsBefore({ read, change }).columns
  const column = columnRead(before, { field, columnCount })
  const columns = at.change === change ? before : columnsPicked({ at, head, field, column })
  if (FieldColumns.equivalence(at.columns, columns)) return ChoiceBuild.cases.AlreadySo.make({})
  const against = { draft, read, allowed: allowedOf(input), field, mine: column }
  const device = columnsBefore({ read, change: change + 1 }).columns
  const hold = O.orElse(columnsHold({ ...against, device, columnCount }), () =>
    lostHold({ ...against, table, columns })
  )
  if (O.isSome(hold)) return held(hold.value)
  const text = yield* ColumnsText.encodeEffect(columns)
  const command = MatchColumn.Command.make({ importId, columns: text, saw: at.matching, opening: read.opening })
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

/** The command of a take-back that nothing holds: what was under the choice's step, or the cell's earlier value. */
const restoreBuild = Effect.fnUntraced(function* (
  input: ValueTakeBack & { readonly isCurrent: boolean }
): Effect.fn.Return<ChoiceBuild, S.SchemaError> {
  const { read, importId, row, patch, observed, step, change, under, isCurrent } = input
  const wasRefused = O.exists(holdOf(input), ({ why }) => HoldReason.guards.TakeBackRefused(why))
  const covered = coveredAfter(read, row, change)
  if (isCurrent && !covered && !wasRefused && O.isSome(under)) {
    const { next, below } = under.value
    const command = yield* UndoRowStep.Command.makeEffect({
      importId,
      row,
      undo: change,
      step,
      sawGroup: read.lastGroup,
      covered,
      madeOn: matchingOf(read),
      sawUndone: undoneAt(read, row),
      opening: read.opening,
      next,
      below
    }).pipe(Effect.mapError((issue) => new S.SchemaError(issue)))
    return ChoiceBuild.cases.Ready.make({ command })
  }
  const restoring = { ...patch, value: observed }
  const command = yield* editCommand({ read, importId, step, row, patch: restoring })
  return O.match(command, {
    onNone: () => ChoiceBuild.cases.AlreadySo.make({}),
    onSome: (restore): ChoiceBuild => ChoiceBuild.cases.Ready.make({ command: restore })
  })
})

/**
 * The command that takes a recorded value back, that nothing has to be sent, or why it waits.
 *
 * **Details**
 *
 * While the choice is the row's decision, the import puts back what was under it, which `under` brings. Otherwise, and
 * after the import refused that once, the cell's earlier value is laid over what the row holds now. `step` names the
 * take-back in the import's history.
 *
 * @category constructors
 */
export const editTakeBack = Effect.fnUntraced(function* (
  input: ValueTakeBack
): Effect.fn.Return<ChoiceBuild, S.SchemaError> {
  const { read, row, patch, observed, change } = input
  const closed = closedHold(read)
  if (O.isSome(closed)) return held(closed.value)
  const isCurrent = O.exists(R.get(read.own, row), (own) => own.change === change)
  const reads = cellReads({ ...input, column: patch.column })
  const isGone = undoneAt(read, row) === change || O.contains(reads, observed)
  if (!isCurrent && isGone) return ChoiceBuild.cases.AlreadySo.make({})
  const isMoved = !isCurrent || isRematched({ ...input, column: patch.column })
  const hold = rowHold({ ...input, column: patch.column, mine: observed, reads, isMoved })
  return O.isSome(hold) ? held(hold.value) : yield* restoreBuild({ ...input, isCurrent })
})
