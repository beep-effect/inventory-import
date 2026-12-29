/**
 * How one choice made on a device becomes a command for the shared import. Each is worked out from a read of the
 * import that holds the outcome of the choice before it, and is saved before it is sent.
 *
 * **Details**
 *
 * A choice the import already reads is settled without a send. One whose place in the import a colleague changed is
 * held on the device until the person has seen that change and chosen.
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

import { DraftStanding } from "../Draft/values/DraftStanding.value.ts"
import type { ImportReviewRead } from "../Draft/values/ImportReviewRead.value.ts"
import type * as MatchColumn from "../Import/commands/MatchColumn.command.ts"
import { ColumnsText, FieldColumns } from "../Import/values/FieldColumns.value.ts"
import { applyPatch } from "../Review/ReviewFold.rules.ts"
import * as DecideRow from "../Review/commands/DecideRow.command.ts"
import { ActionNotice, ActionNoticeText } from "../Review/values/ActionNotice.value.ts"
import type { Patch } from "../Review/values/Patch.value.ts"
import { FlagsText } from "../values/FlagsText.value.ts"
import { allowedOf } from "./ChoiceDelivery.rules.ts"
import { columnPick, columnsPicked } from "./ColumnPick.rules.ts"
import { rowBasis } from "./ReviewBasis.rules.ts"
import {
  cellReads,
  columnsHold,
  columnsNow,
  decisionOf,
  lostHold,
  rowShown,
  unseenMatch,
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
export const closedHold = ({ place: { standing } }: ImportReviewRead): O.Option<ChoiceHold> =>
  DraftStanding.is.Open(standing)
    ? O.none()
    : O.some(ChoiceHold.make({ shown: O.none(), why: HoldReason.cases.ImportClosed.make({ standing }) }))

/**
 * The command for a column picked on the device, that nothing has to be sent, or why the choice waits.
 *
 * **Details**
 *
 * `device` is what every field read on the device just before the pick. The match sends every field's column, so a
 * colleague's match of any other field holds it too. A pick the import already reads is settled before that.
 *
 * @category constructors
 */
export const matchBuild = Effect.fnUntraced(function* (input: {
  readonly draft: SharedDraft
  readonly id: string
  readonly read: ImportReviewRead
  readonly importId: ImportId
  readonly table: StagedTable
  readonly choice: Pick<MappingChoice, "field" | "column">
  readonly device: FieldColumns
}): Effect.fn.Return<ChoiceBuild, S.SchemaError> {
  const { draft, read, importId, table, device } = input
  const { field, column } = input.choice
  const closed = closedHold(read)
  if (O.isSome(closed)) return held(closed.value)
  const at = columnsNow(read)
  const head = StagedHead.make(table)
  const columns = columnsPicked({ at, head, field, column })
  if (FieldColumns.equivalence(at.columns, columns)) return ChoiceBuild.cases.AlreadySo.make({})
  const against = { draft, read, allowed: allowedOf(input), field, mine: column }
  const hold = O.orElse(columnsHold({ ...against, device, columnCount: head.columns.length }), () =>
    lostHold({ ...against, table, columns })
  )
  if (O.isSome(hold)) return held(hold.value)
  const command = yield* columnPick({ importId, opening: read.opening, at, head, field, column })
  return ChoiceBuild.cases.Ready.make({ command })
})

/** A value typed into one cell. */
type Edit = Extract<Patch, { readonly kind: "Edit" }>

/**
 * The decision that lays one typed value over what the import holds for a row now, or none when the row's whole
 * decision stays exactly as it is.
 *
 * @category constructors
 */
export const editCommand = Effect.fnUntraced(function* (input: {
  readonly read: ImportReviewRead
  readonly importId: ImportId
  readonly step: Uuid
  readonly row: RowId
  readonly patch: Edit
}): Effect.fn.Return<O.Option<DecideRow.Command>, S.SchemaError> {
  const { read, importId, step, row, patch } = input
  const before = decisionOf(input)
  const decision = applyPatch(before, patch)
  if (O.exists(before, (one) => RowDecision.equivalence(one, decision))) return O.none()
  const flags = yield* FlagsText.encodeEffect(decision)
  const notice = yield* ActionNoticeText.decodeEffect(ActionNotice.cases.ActionChanged.make({}))
  const command = yield* DecideRow.Command.makeEffect({
    importId,
    row,
    step,
    label: "Value changed",
    notice,
    ...rowBasis({ read, row, decision }),
    flags
  }).pipe(Effect.mapError((issue) => new S.SchemaError(issue)))
  return O.some(command)
})

/**
 * The hold of a value that goes to one cell, or none.
 *
 * **Details**
 *
 * `mine` is what the person wants the cell to read, `reads` what it reads now, and `isMoved` whether that is news to
 * them. A row the review no longer lists has no cell to write to, so nothing lets the value pass there.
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
  const { draft, read, row, mine, reads, isMoved } = input
  const cellChanged = HoldReason.cases.CellChanged.make({
    mine,
    reads,
    by: O.flatMap(unseenMatch(input), ({ by }) => by)
  })
  if (O.isNone(reads)) return O.some(ChoiceHold.make({ shown: O.none(), why: cellChanged }))
  const now = rowShown({ read, row, reads })
  if (O.exists(allowedOf(input), (seen) => ShownImport.equivalence(seen, now))) return O.none()
  const why = O.match(unseenOnRow({ draft, read, shown: now }), {
    onNone: (): O.Option<HoldReason> => (isMoved ? O.some(cellChanged) : O.none()),
    onSome: ({ by }) => O.some(HoldReason.cases.RowDecided.make({ mine, reads, by, decision: decisionOf(input) }))
  })
  return O.map(why, (reason) => ChoiceHold.make({ shown: O.some(now), why: reason }))
}

/**
 * The command for a value typed on the device, that nothing has to be sent, or why the choice waits.
 *
 * **Details**
 *
 * The command carries the row's whole decision, so it builds on what the import holds for the row now. A colleague's
 * decision on any cell of the row holds it until the person was shown that decision. `observed` is what the cell read
 * on the device before the value was typed. `step` is the choice's id in the draft, which names it when it is
 * withdrawn.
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
  readonly read: ImportReviewRead
  readonly importId: ImportId
  readonly table: StagedTable
  readonly row: RowId
  readonly patch: Edit
  readonly observed: string
}): Effect.fn.Return<ChoiceBuild, S.SchemaError> {
  const { step, patch, observed } = input
  const { column, value: mine } = patch
  const closed = closedHold(input.read)
  if (O.isSome(closed)) return held(closed.value)
  const command = yield* editCommand(input)
  if (O.isNone(command)) return ChoiceBuild.cases.AlreadySo.make({})
  const reads = cellReads({ ...input, column })
  const hold = rowHold({ ...input, id: step, column, mine, reads, isMoved: !O.contains(reads, observed) })
  return O.isSome(hold) ? held(hold.value) : ChoiceBuild.cases.Ready.make({ command: command.value })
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
