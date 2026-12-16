/**
 * This visit's saved edits and their undo, pure: what a save or an undo sent does to the log, which undo is sent next
 * or why none is, and the line's sentences of each.
 *
 * **Details**
 *
 * The log is a chain. An entry may be undone only while every write to its row since it was this visit's, each sent at
 * the revision the one before it wrote. A save sent at a revision this visit did not last write (someone wrote in
 * between) takes the row's earlier entries out; an undo is sent at the revision this visit last wrote, and is refused
 * before sending when the row as the table holds it is newer. So an undo never writes over a change the person has not
 * seen. A revision rises by one with each write, so a save answered at its own revision and one more is the one that
 * wrote it.
 *
 * Decisions a-saved-edit-is-undone-while-the-record-is-unchanged and
 * an-edit-over-a-value-its-column-cannot-hold-is-not-undone.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"

import type { RecordKey, Revision } from "@beep/table-schema/Edit"
import { CellEdit, EditLog, EditValue, LogNote, SavedEdit, SentEdit, UndoRefused } from "@beep/table-schema/Edit"

import { checkWords, conflictWords, logWords } from "./EditWords.data.ts"
import { SaveAnswer } from "./values/SaveAnswer.value.ts"

/**
 * The log after an answer, and what its line says of it.
 *
 * @category models
 */
export interface AfterSent {
  readonly log: EditLog
  readonly notes: ReadonlyArray<LogNote>
}

const withEdits: {
  (change: {
    readonly edits?: ReadonlyArray<SavedEdit>
    readonly wrote?: HashMap.HashMap<RecordKey, Revision>
    readonly out?: HashSet.HashSet<RecordKey>
  }): (log: EditLog) => EditLog
  (
    log: EditLog,
    change: {
      readonly edits?: ReadonlyArray<SavedEdit>
      readonly wrote?: HashMap.HashMap<RecordKey, Revision>
      readonly out?: HashSet.HashSet<RecordKey>
    }
  ): EditLog
} = dual(
  2,
  (
    log: EditLog,
    change: {
      readonly edits?: ReadonlyArray<SavedEdit>
      readonly wrote?: HashMap.HashMap<RecordKey, Revision>
      readonly out?: HashSet.HashSet<RecordKey>
    }
  ): EditLog => EditLog.make({ edits: log.edits, wrote: log.wrote, out: log.out, ...change })
)

/**
 * The log with every entry of `row` taken out: an undo of it was refused, so that record will not be unchanged again.
 *
 * @category combinators
 */
export const forgetRow: {
  /**
   * Data-last: the row first, for a pipe from the log.
   *
   * **Example** (A save on its way is not forgotten)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as HashSet from "effect/HashSet"
   * import { EditLog, RecordKey } from "@beep/table-schema/Edit"
   * import { forgetRow, sending } from "@inventory/data-table/EditLog.rules"
   *
   * const bolt = RecordKey.make("SKU-1")
   * const log = pipe(EditLog.make({}), sending(bolt), forgetRow(bolt))
   * HashSet.has(log.out, bolt) // => true
   * ```
   */
  (row: RecordKey): (log: EditLog) => EditLog
  /**
   * Data-first: the log and the row.
   *
   * **Example** (Forget a row of an empty log)
   *
   * ```ts
   * import { EditLog, RecordKey } from "@beep/table-schema/Edit"
   * import { forgetRow } from "@inventory/data-table/EditLog.rules"
   *
   * forgetRow(EditLog.make({}), RecordKey.make("SKU-1")).edits.length // => 0
   * ```
   */
  (log: EditLog, row: RecordKey): EditLog
} = dual(2, (log: EditLog, row: RecordKey): EditLog =>
  withEdits(log, { edits: A.filter(log.edits, (edit) => edit.row !== row) })
)

/**
 * The log as a save or an undo of `row` is sent: the row has one on its way, and no undo is sent until it answers.
 *
 * @category combinators
 */
export const sending: {
  /**
   * Data-last: the row first, for a pipe from the log.
   *
   * **Example** (A save goes out)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as HashSet from "effect/HashSet"
   * import { EditLog, RecordKey } from "@beep/table-schema/Edit"
   * import { sending } from "@inventory/data-table/EditLog.rules"
   *
   * const bolt = RecordKey.make("SKU-1")
   * pipe(EditLog.make({}), sending(bolt), (log) => HashSet.has(log.out, bolt)) // => true
   * ```
   */
  (row: RecordKey): (log: EditLog) => EditLog
  /**
   * Data-first: the log and the row.
   *
   * **Example** (One row on its way)
   *
   * ```ts
   * import * as HashSet from "effect/HashSet"
   * import { EditLog, RecordKey } from "@beep/table-schema/Edit"
   * import { sending } from "@inventory/data-table/EditLog.rules"
   *
   * HashSet.size(sending(EditLog.make({}), RecordKey.make("SKU-1")).out) // => 1
   * ```
   */
  (log: EditLog, row: RecordKey): EditLog
} = dual(2, (log: EditLog, row: RecordKey): EditLog => withEdits(log, { out: HashSet.add(log.out, row) }))

// The row's earlier entries out, with the note when there were any.
const dropRow: {
  (row: RecordKey, note: LogNote): (log: EditLog) => AfterSent
  (log: EditLog, row: RecordKey, note: LogNote): AfterSent
} = dual(3, (log: EditLog, row: RecordKey, note: LogNote): AfterSent => {
  const kept = forgetRow(log, row)
  return { log: kept, notes: kept.edits.length < log.edits.length ? [note] : [] }
})

const afterSave: {
  (edit: CellEdit, answer: SaveAnswer): (log: EditLog) => AfterSent
  (log: EditLog, edit: CellEdit, answer: SaveAnswer): AfterSent
} = dual(3, (log: EditLog, edit: CellEdit, answer: SaveAnswer): AfterSent => {
  if (!SaveAnswer.guards.Saved(answer)) return { log, notes: [] }
  const { saved } = answer
  // Written by this save: answered one revision on from the one it was sent at, and sent at the one this visit last
  // wrote (or at the first this visit saw of the row).
  const wroteIt = saved === edit.revision + 1
  const chained = log.wrote.pipe(
    HashMap.get(edit.row),
    O.match({
      onNone: () => true,
      onSome: (wrote) => wrote === edit.revision
    })
  )
  const dropped =
    wroteIt && chained
      ? { log, notes: [] }
      : dropRow(log, edit.row, LogNote.cases.EarlierDropped.make({ row: edit.row }))
  const wrote = HashMap.set(dropped.log.wrote, edit.row, saved)
  if (!wroteIt) return { log: withEdits(dropped.log, { wrote }), notes: dropped.notes }
  const entry = SavedEdit.make(Struct.assign(edit, { saved }))
  // The value it replaced is not one its column can hold: nothing is written back, so the edit is not undone.
  if (EditValue.guards.NotOwn(edit.before))
    return {
      log: withEdits(dropped.log, { wrote }),
      notes: A.append(dropped.notes, LogNote.cases.CannotUndo.make({ edit: entry }))
    }
  return { log: withEdits(dropped.log, { wrote, edits: A.prepend(dropped.log.edits, entry) }), notes: dropped.notes }
})

const afterUndo: {
  (edit: CellEdit, answer: SaveAnswer): (log: EditLog) => AfterSent
  (log: EditLog, edit: CellEdit, answer: SaveAnswer): AfterSent
} = dual(3, (log: EditLog, edit: CellEdit, answer: SaveAnswer): AfterSent => {
  const refused = dropRow(log, edit.row, LogNote.cases.NotUndone.make({ row: edit.row }))
  if (!SaveAnswer.guards.Saved(answer) || answer.saved !== edit.revision + 1)
    return { log: refused.log, notes: [LogNote.cases.NotUndone.make({ row: edit.row })] }
  // The undone entry is the row's newest; the rest of its chain stays, at the revision the undo wrote.
  const newest = A.findFirstIndex(log.edits, (entry) => entry.row === edit.row)
  return {
    log: withEdits(log, {
      edits: O.match(newest, { onNone: () => log.edits, onSome: (index) => A.remove(log.edits, index) }),
      wrote: HashMap.set(log.wrote, edit.row, answer.saved)
    }),
    notes: []
  }
})

/**
 * The log after the source answered what this visit sent, and what the line says of it.
 *
 * **Details**
 *
 * - A save that wrote, sent at the revision this visit last wrote to its row (or the first it saw), joins the log at
 *   its head. Sent at another revision, someone wrote in between: the row's earlier entries leave the log
 *   (`EarlierDropped`) and the save joins alone.
 * - A save over a value its column cannot hold is not logged (`CannotUndo`): nothing is written back that its column
 *   could not hold.
 * - A save the source answered without writing (someone else had stored the very value) is not this visit's: the
 *   row's earlier entries leave.
 * - A refused or conflicted save changes nothing but the row's save being out.
 * - An undo that wrote takes its entry out; a refused one takes every entry of its row out (`NotUndone`).
 *
 * @category combinators
 */
export const afterSent: {
  /**
   * Data-last: what was sent and the answer first, for a pipe from the log.
   *
   * **Example** (A save that wrote joins the log)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { CellEdit, EditLog, EditValue, RecordKey, SentEdit } from "@beep/table-schema/Edit"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { afterSent, sending } from "@inventory/data-table/EditLog.rules"
   * import { SaveAnswer } from "@inventory/data-table/values/SaveAnswer.value"
   *
   * const row = RecordKey.make("A-1")
   * const edit = CellEdit.make({
   *   row,
   *   property: PropertyApiName.make("quantity"),
   *   before: EditValue.cases.Integer.make({ value: 8 }),
   *   after: EditValue.cases.Integer.make({ value: 12 }),
   *   revision: 1
   * })
   * const answered = pipe(
   *   sending(EditLog.make({}), row),
   *   afterSent(SentEdit.cases.Save.make({ edit }), SaveAnswer.cases.Saved.make({ saved: 2 }))
   * )
   * answered.log.edits.length // => 1
   * ```
   */
  (sent: SentEdit, answer: SaveAnswer): (log: EditLog) => AfterSent
  /**
   * Data-first: the log, what was sent and the answer.
   *
   * **Example** (A save the source did not write is not this visit's)
   *
   * ```ts
   * import { CellEdit, EditLog, EditValue, RecordKey, SentEdit } from "@beep/table-schema/Edit"
   * import { PropertyApiName } from "@beep/table-schema/Identifier"
   * import { afterSent } from "@inventory/data-table/EditLog.rules"
   * import { SaveAnswer } from "@inventory/data-table/values/SaveAnswer.value"
   *
   * const edit = CellEdit.make({
   *   row: RecordKey.make("A-1"),
   *   property: PropertyApiName.make("quantity"),
   *   before: EditValue.cases.Integer.make({ value: 8 }),
   *   after: EditValue.cases.Integer.make({ value: 12 }),
   *   revision: 1
   * })
   * const answer = SaveAnswer.cases.Saved.make({ saved: 5 })
   * afterSent(EditLog.make({}), SentEdit.cases.Save.make({ edit }), answer).log.edits.length // => 0
   * ```
   */
  (log: EditLog, sent: SentEdit, answer: SaveAnswer): AfterSent
} = dual(3, (log: EditLog, sent: SentEdit, answer: SaveAnswer): AfterSent => {
  const answered = withEdits(log, { out: HashSet.remove(log.out, sent.edit.row) })
  return SentEdit.match(sent, {
    Save: ({ edit }) => afterSave(answered, edit, answer),
    Undo: ({ edit }) => afterUndo(answered, edit, answer)
  })
})

/**
 * The undo to send next, or why none: the newest entry's values swapped, sent at the revision this visit last wrote to
 * its row. `rows` is each row's revision as the table holds it; a row it does not hold is gone.
 *
 * **Details**
 *
 * - Nothing: the log is empty.
 * - StillSaving: a save or an undo of this visit is on its way; an undo sent now would race it.
 * - ChangedSince: the row is newer than this visit last wrote it, or gone. Take its entries out with `forgetRow`.
 *
 * @category getters
 */
export const undoOf: {
  /**
   * Data-last: each row's revision first, for a pipe from the log.
   *
   * **Example** (Nothing to undo yet)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import * as HashMap from "effect/HashMap"
   * import * as Result from "effect/Result"
   * import { EditLog } from "@beep/table-schema/Edit"
   * import { undoOf } from "@inventory/data-table/EditLog.rules"
   *
   * pipe(EditLog.make({}), undoOf(HashMap.empty()), Result.isFailure) // => true
   * ```
   */
  (rows: HashMap.HashMap<RecordKey, Revision>): (log: EditLog) => Result.Result<CellEdit, UndoRefused>
  /**
   * Data-first: the log and each row's revision.
   *
   * **Example** (An empty log sends no undo)
   *
   * ```ts
   * import * as HashMap from "effect/HashMap"
   * import * as Result from "effect/Result"
   * import { EditLog } from "@beep/table-schema/Edit"
   * import { undoOf } from "@inventory/data-table/EditLog.rules"
   *
   * Result.isSuccess(undoOf(EditLog.make({}), HashMap.empty())) // => false
   * ```
   */
  (log: EditLog, rows: HashMap.HashMap<RecordKey, Revision>): Result.Result<CellEdit, UndoRefused>
} = dual(2, (log: EditLog, rows: HashMap.HashMap<RecordKey, Revision>): Result.Result<CellEdit, UndoRefused> =>
  O.match(A.head(log.edits), {
    onNone: () => Result.fail(UndoRefused.cases.Nothing.make({})),
    onSome: (entry) =>
      O.match(log.out.pipe(A.fromIterable, A.head), {
        onSome: (row) => Result.fail(UndoRefused.cases.StillSaving.make({ row })),
        onNone: () => {
          // Undone at the revision last written for the record, else the one the edit was saved at.
          const undoAt = (wrote: Revision) => {
            const changed = rows.pipe(
              HashMap.get(entry.row),
              O.match({
                onNone: () => true,
                onSome: (held) => held > wrote
              })
            )
            return changed
              ? Result.fail(UndoRefused.cases.ChangedSince.make({ row: entry.row }))
              : Result.succeed(
                  CellEdit.make({
                    row: entry.row,
                    property: entry.property,
                    before: entry.after,
                    after: entry.before,
                    revision: wrote
                  })
                )
          }
          return log.wrote.pipe(HashMap.get(entry.row), O.match({ onNone: () => undoAt(entry.saved), onSome: undoAt }))
        }
      })
  })
)

// -----------------------------------------------------------------------------
// The line's sentences
// -----------------------------------------------------------------------------

/**
 * What the line says when a row's earlier edits can no longer be undone, naming the record.
 *
 * @category formatting
 */
export const earlierDroppedSentence = (title: string): string =>
  `${logWords.earlierDropped.before} ${title} ${logWords.earlierDropped.after}`

/**
 * The line after a save over a value its column cannot hold: the record, the column, the value set, and why it cannot
 * be undone, naming the column and the old value.
 *
 * @category formatting
 */
export const cannotUndoSentence = (input: {
  readonly title: string
  readonly label: string
  readonly old: string
  readonly now: string
}): string =>
  `${input.title} · ${input.label}: ${logWords.setTo} ${input.now} · ${input.label} ${checkWords.cannotHold} ${input.old}, ${logWords.cannotUndo}`

/**
 * What the line says when no undo is sent, naming the record where there is one.
 *
 * @category formatting
 */
export const undoRefusedSentence: {
  /**
   * Data-last: how a record is named first, for a pipe from the refusal.
   *
   * **Example** (A row still saving)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { RecordKey, UndoRefused } from "@beep/table-schema/Edit"
   * import { undoRefusedSentence } from "@inventory/data-table/EditLog.rules"
   *
   * const refused = UndoRefused.cases.StillSaving.make({ row: RecordKey.make("SKU-1") })
   * pipe(refused, undoRefusedSentence(() => "Bolt")) // => "Wait: Bolt is still saving."
   * ```
   */
  (titleOf: (row: RecordKey) => string): (refused: UndoRefused) => string
  /**
   * Data-first: the refusal and how a record is named.
   *
   * **Example** (Nothing to undo)
   *
   * ```ts
   * import { UndoRefused } from "@beep/table-schema/Edit"
   * import { undoRefusedSentence } from "@inventory/data-table/EditLog.rules"
   *
   * undoRefusedSentence(UndoRefused.cases.Nothing.make({}), () => "Bolt") // => "Nothing to undo."
   * ```
   */
  (refused: UndoRefused, titleOf: (row: RecordKey) => string): string
} = dual(2, (refused: UndoRefused, titleOf: (row: RecordKey) => string): string =>
  UndoRefused.match(refused, {
    Nothing: () => logWords.nothing,
    StillSaving: ({ row }) => `${logWords.stillSaving.before} ${titleOf(row)} ${logWords.stillSaving.after}`,
    ChangedSince: ({ row }) => `${logWords.changedSince.before} ${titleOf(row)} ${logWords.changedSince.after}`
  })
)

/**
 * The line after a save: the record, the column, and the value before and after ("Brass Pallet Wrap · Qty on hand: 8
 * to 12"); the line's Undo follows it (decision the-line-after-a-save-sits-under-the-toolbar-and-names-the-record).
 *
 * @category formatting
 */
export const savedSentence = (input: {
  readonly title: string
  readonly label: string
  readonly old: string
  readonly now: string
}): string => `${input.title} · ${input.label}: ${input.old} ${logWords.to} ${input.now}`

/**
 * The line after an undo: the record, the column, and the value put back ("Brass Pallet Wrap · Qty on hand: 12 back to
 * 8").
 *
 * @category formatting
 */
export const undoneSentence = (input: {
  readonly title: string
  readonly label: string
  readonly old: string
  readonly now: string
}): string => `${input.title} · ${input.label}: ${input.old} ${logWords.backTo} ${input.now}`

/**
 * The line after a save the source refused: the record, then the source's words.
 *
 * @category formatting
 */
export const refusedSentence = (input: { readonly title: string; readonly words: string }): string =>
  `${input.title} · ${input.words}`

/**
 * What a cell says when someone saved its record after its editor opened: the value stored now, or that it is still
 * the value the editor opened on.
 *
 * @category formatting
 */
export const conflictSentence = (input: {
  readonly label: string
  readonly stored: string
  readonly unchanged: boolean
}): string =>
  input.unchanged
    ? `${conflictWords.meanwhile}; ${input.label} ${conflictWords.isStill} ${input.stored}.`
    : `${conflictWords.meanwhile}: ${input.label} ${conflictWords.isNow} ${input.stored}.`
