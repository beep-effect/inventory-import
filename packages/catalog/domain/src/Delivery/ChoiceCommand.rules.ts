/**
 * How one choice made on a device becomes a command for the shared import. Each is worked out from a read of the
 * import that holds the outcome of the choice before it, and is saved before it is sent.
 *
 * **Details**
 *
 * A choice whose place in the import has changed since is held on the device: what a colleague put there is never
 * replaced without a word.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { englishReviewFormatters } from "@inventory/catalog-contract/Import/RowReason.catalog"
import type { MappingChoice } from "@inventory/catalog-contract/Import/values/MappingChoice.value"
import type { StagedTable } from "@inventory/catalog-contract/Staging/Staged.read"
import type { StagedHead } from "@inventory/catalog-contract/Staging/values/StagedHead.value"
import { fields } from "@inventory/catalog-contract/values/Field.value"
import type { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import type { RowId } from "@inventory/catalog-contract/values/RowId.id"
import type { Uuid } from "@inventory/catalog-contract/values/Uuid.value"

import { DraftStanding } from "../Draft/values/DraftStanding.value.ts"
import type { ImportReviewRead } from "../Draft/values/ImportReviewRead.value.ts"
import { sameColumn } from "../Import/Rematch.rules.ts"
import type * as MatchColumn from "../Import/commands/MatchColumn.command.ts"
import { MatchingColumns } from "../Import/values/ColumnsAt.value.ts"
import { ColumnsText, columnRead, fieldColumnsOf } from "../Import/values/FieldColumns.value.ts"
import { itemsOfRow, review } from "../Review/Review.rules.ts"
import { applyPatch } from "../Review/ReviewFold.rules.ts"
import * as DecideRow from "../Review/commands/DecideRow.command.ts"
import { ActionNotice, ActionNoticeText } from "../Review/values/ActionNotice.value.ts"
import type { Patch } from "../Review/values/Patch.value.ts"
import { FlagsText } from "../values/FlagsText.value.ts"
import { columnPick } from "./ColumnPick.rules.ts"
import { rowBasis } from "./ReviewBasis.rules.ts"
import { ChoiceBuild } from "./values/ChoiceBuild.value.ts"
import { SendAnswer } from "./values/SendAnswer.value.ts"

/** The columns the import reads now. A read that lists no matching yet is on the columns as they were staged. */
const columnsNow = (read: ImportReviewRead): MatchingColumns => {
  const staged = MatchingColumns.make({ matching: 0, change: 0, columns: fieldColumnsOf(read.mapping) })
  return A.lastNonEmpty(A.prepend(read.columnsAt, staged))
}

/**
 * The command for a column picked on the device, or why the choice stays there.
 *
 * **Details**
 *
 * `observed` is the column the field read on the device just before the pick. A field that reads another column in the
 * import by now was matched by a colleague.
 *
 * @category constructors
 */
export const matchBuild = Effect.fnUntraced(function* (input: {
  readonly read: ImportReviewRead
  readonly importId: ImportId
  readonly head: StagedHead
  readonly choice: Pick<MappingChoice, "field" | "column">
  readonly observed: O.Option<number>
}): Effect.fn.Return<ChoiceBuild, S.SchemaError> {
  const { read, importId, head, observed } = input
  const { field, column } = input.choice
  const { standing } = read.place
  if (!DraftStanding.is.Open(standing)) return ChoiceBuild.cases.ImportClosed.make({ standing })
  const at = columnsNow(read)
  const now = columnRead(at.columns, { field, columnCount: head.columns.length })
  if (!sameColumn(now, observed)) return ChoiceBuild.cases.ColumnChanged.make({ column: now })
  const command = yield* columnPick({ importId, opening: read.opening, at, head, field, column })
  return ChoiceBuild.cases.Ready.make({ command })
})

/**
 * The command for a value typed on the device, or why the choice stays there.
 *
 * **Details**
 *
 * The command carries the row's whole decision, so it builds on what the import holds for the row now: the device's
 * own earlier values and what a colleague settled in its other cells. `observed` is what the cell read on the device
 * before the value was typed. `step` is the choice's id in the draft, which names it when it is withdrawn.
 *
 * **Gotchas**
 *
 * The cell is compared as the whole review shows it, so one build reviews the whole table.
 *
 * @category constructors
 */
export const editBuild = Effect.fnUntraced(function* (input: {
  readonly read: ImportReviewRead
  readonly importId: ImportId
  readonly table: StagedTable
  readonly step: Uuid
  readonly row: RowId
  readonly patch: Extract<Patch, { readonly kind: "Edit" }>
  readonly observed: string
}): Effect.fn.Return<ChoiceBuild, S.SchemaError> {
  const { read, importId, table, step, row, patch, observed } = input
  const { standing } = read.place
  if (!DraftStanding.is.Open(standing)) return ChoiceBuild.cases.ImportClosed.make({ standing })
  const decisions = R.fromIterableWith(read.decisions, (held) => [held.row, held.decision])
  const { choices, storedItems, createdIds, suggestions } = read
  const shown = review({
    formatters: englishReviewFormatters,
    table,
    choices,
    decisions,
    storedItems,
    createdIds,
    suggestions,
    itemsOf: itemsOfRow
  })
  const reads = O.all({
    field: A.findFirst(fields, (field) => field === patch.column),
    line: A.findFirst(shown.rows, ({ id }) => id === row)
  }).pipe(O.map(({ field, line }) => line.values[field]))
  if (!O.contains(reads, observed)) return ChoiceBuild.cases.CellChanged.make({ reads })

  const decision = applyPatch(R.get(decisions, row), patch)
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
  return ChoiceBuild.cases.Ready.make({ command })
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
