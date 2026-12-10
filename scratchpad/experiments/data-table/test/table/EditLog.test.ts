/**
 * This visit's saved edits and their undo, case by case over the held items: two edits undone in turn; an edit whose
 * row someone changed before the next, and one met by a conflict the person settled with "Save mine", each leaving
 * nothing to undo for the first; an undo while a save is out; an undo of a row changed since; and an edit over a value
 * its column cannot hold, which is not undone and whose line names the column and the old value.
 */
import { describe, expect, it, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as Struct from "effect/Struct"

import {
  CellEdit,
  EditLog,
  EditValue,
  LogNote,
  RecordKey,
  SavedEdit,
  SentEdit,
  UndoRefused
} from "@beep/table-schema/Edit"
import { PropertyApiName } from "@beep/table-schema/Identifier"

import {
  afterSent,
  cannotUndoSentence,
  conflictSentence,
  earlierDroppedSentence,
  refusedSentence,
  savedSentence,
  sending,
  undoOf,
  undoRefusedSentence,
  undoneSentence
} from "@inventory/data-table/EditLog.rules"
import { SaveAnswer } from "@inventory/data-table/values/SaveAnswer.value"

import { sampleItemsLayer } from "../../source/SampleItems.layer.ts"
import type { SampleItems } from "../../source/SampleItems.service.ts"
import type { UndoSent } from "./EditLog.fixture.ts"
import { visitOf, whole } from "./EditLog.fixture.ts"

const nothing = Result.fail(UndoRefused.cases.Nothing.make({}))
const accepted = (undone: Result.Result<UndoSent, UndoRefused>) =>
  Result.isSuccess(undone) && SaveAnswer.guards.Saved(undone.success.answer)

layer(sampleItemsLayer)("undo over the held items", (it) => {
  it.effect(
    "A, B, undo B, undo A: both accepted, and the row is as it was",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SampleItems> {
      const visit = yield* visitOf()
      const row = O.getOrThrow(A.head(visit.rows))
      const start = yield* visit.quantityNow(row)
      yield* visit.edit(row, start + 1)
      yield* visit.edit(row, start + 2)
      const undoneB = yield* visit.undo
      const afterB = yield* visit.quantityNow(row)
      const undoneA = yield* visit.undo
      const afterA = yield* visit.quantityNow(row)
      const more = yield* visit.undo
      expect([accepted(undoneB), afterB, accepted(undoneA), afterA]).toEqual([true, start + 1, true, start])
      expect(more).toEqual(nothing)
    })
  )

  it.effect(
    "A, someone else, C, undo C, undo A: nothing is left to undo for A, and the line said so once",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SampleItems> {
      const visit = yield* visitOf()
      const row = O.getOrThrow(A.head(visit.rows))
      const start = yield* visit.quantityNow(row)
      yield* visit.edit(row, start + 1)
      yield* visit.other(row, start + 5)
      yield* visit.edit(row, start + 7)
      const notes = yield* Ref.get(visit.notes)
      const undoneC = yield* visit.undo
      const afterC = yield* visit.quantityNow(row)
      const undoneA = yield* visit.undo
      const end = yield* visit.quantityNow(row)
      expect(notes).toEqual([LogNote.cases.EarlierDropped.make({ row })])
      expect([accepted(undoneC), afterC, end]).toEqual([true, start + 5, start + 5])
      expect(undoneA).toEqual(nothing)
    })
  )

  it.effect(
    "A, someone else, B in conflict, Save mine, undo B, undo A: B's undo puts their value back, and nothing is left for A",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SampleItems> {
      const visit = yield* visitOf()
      const row = O.getOrThrow(A.head(visit.rows))
      const start = yield* visit.quantityNow(row)
      yield* visit.edit(row, start + 1)
      yield* visit.conflict(row, start + 2, start + 5)
      const mine = yield* visit.quantityNow(row)
      const undoneB = yield* visit.undo
      const afterB = yield* visit.quantityNow(row)
      const undoneA = yield* visit.undo
      expect([mine, accepted(undoneB), afterB]).toEqual([start + 2, true, start + 5])
      expect(undoneA).toEqual(nothing)
    })
  )

  it.effect(
    "A, someone else, undo: not undone, and the row's entries leave the log",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, never, SampleItems> {
      const visit = yield* visitOf()
      const row = O.getOrThrow(A.head(visit.rows))
      const start = yield* visit.quantityNow(row)
      yield* visit.edit(row, start + 1)
      yield* visit.other(row, start + 5)
      const refused = yield* visit.undo
      const end = yield* visit.quantityNow(row)
      const more = yield* visit.undo
      expect(refused).toEqual(Result.fail(UndoRefused.cases.ChangedSince.make({ row })))
      expect(end).toBe(start + 5)
      expect(more).toEqual(nothing)
    })
  )
})

const row = RecordKey.make("00000001-0000-4000-8000-000000000012")
const qty = PropertyApiName.make("quantityOnHand")

describe("the log's rules", () => {
  it("no undo is sent while a save of this visit is out", () => {
    const edit = CellEdit.make({ row, property: qty, before: whole(8), after: whole(12), revision: 1 })
    const saved = afterSent(
      EditLog.make({}),
      SentEdit.cases.Save.make({ edit }),
      SaveAnswer.cases.Saved.make({ saved: 2 })
    )
    const out = sending(saved.log, RecordKey.make("00000001-0000-4000-8000-000000000013"))
    expect(undoOf(out, HashMap.make([row, 2]))).toEqual(
      Result.fail(UndoRefused.cases.StillSaving.make({ row: RecordKey.make("00000001-0000-4000-8000-000000000013") }))
    )
    expect(undoOf(saved.log, HashMap.make([row, 2]))).toEqual(
      Result.succeed(CellEdit.make({ row, property: qty, before: whole(12), after: whole(8), revision: 2 }))
    )
  })

  it("an edit over a value its column cannot hold is not undone, and its line names the column and the old value", () => {
    const edit = CellEdit.make({
      row,
      property: qty,
      before: EditValue.cases.NotOwn.make({ shown: "21.5" }),
      after: whole(21),
      revision: 1
    })
    const saved = afterSent(
      EditLog.make({}),
      SentEdit.cases.Save.make({ edit }),
      SaveAnswer.cases.Saved.make({ saved: 2 })
    )
    expect(saved.log.edits).toEqual([])
    expect(saved.notes).toEqual([
      LogNote.cases.CannotUndo.make({ edit: SavedEdit.make(Struct.assign(edit, { saved: 2 })) })
    ])
    expect(undoOf(saved.log, HashMap.make([row, 2]))).toEqual(Result.fail(UndoRefused.cases.Nothing.make({})))
    expect(cannotUndoSentence({ title: "Brass Pallet Wrap", label: "Qty on hand", old: "21.5", now: "21" })).toBe(
      "Brass Pallet Wrap · Qty on hand: set to 21 · Qty on hand cannot hold 21.5, so this cannot be undone."
    )
  })

  it("says each refused undo and the dropped edits in the report's words", () => {
    const titleOf = () => "Brass Pallet Wrap"
    expect(
      A.map(
        [
          UndoRefused.cases.Nothing.make({}),
          UndoRefused.cases.StillSaving.make({ row }),
          UndoRefused.cases.ChangedSince.make({ row })
        ],
        undoRefusedSentence(titleOf)
      )
    ).toEqual([
      "Nothing to undo.",
      "Wait: Brass Pallet Wrap is still saving.",
      "Not undone: someone changed Brass Pallet Wrap since."
    ])
    expect(earlierDroppedSentence("Brass Pallet Wrap")).toBe(
      "Your earlier edits to Brass Pallet Wrap can no longer be undone: someone changed it since."
    )
  })
})

describe("the line's sentences after a save", () => {
  it("names the record, the column and the values, in the decided words", () => {
    const edit = { title: "Brass Pallet Wrap", label: "Qty on hand", old: "8", now: "12" }
    expect(savedSentence(edit)).toBe("Brass Pallet Wrap · Qty on hand: 8 to 12")
    expect(undoneSentence({ ...edit, old: "12", now: "8" })).toBe("Brass Pallet Wrap · Qty on hand: 12 back to 8")
    expect(refusedSentence({ title: "Brass Pallet Wrap", words: "Qty on hand cannot hold -5." })).toBe(
      "Brass Pallet Wrap · Qty on hand cannot hold -5."
    )
    expect(conflictSentence({ label: "Qty on hand", stored: "10", unchanged: false })).toBe(
      "Someone saved this item meanwhile: Qty on hand is now 10."
    )
    expect(conflictSentence({ label: "Qty on hand", stored: "8", unchanged: true })).toBe(
      "Someone saved this item meanwhile; Qty on hand is still 8."
    )
  })
})
