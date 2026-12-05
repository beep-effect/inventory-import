/**
 * The undo chain over any sequence, on the held items: with no other writer, undoing every edit restores every row
 * exactly; with other people's writes and conflicts settled by "Save mine" among them, no undo writes over a value the
 * person has not seen. And one cell's editor over the held source: someone else's save between Opened and Confirmed
 * always ends in a conflict and never in a write, unless they saved the very value typed.
 */
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SubscriptionRef from "effect/SubscriptionRef"

import { update } from "@inventory/data-table/CellEdit.rules"
import { initial } from "@inventory/data-table/CellEdit.data"
import { State } from "@inventory/data-table/values/State.value"
import { SaveAnswer } from "@inventory/data-table/values/SaveAnswer.value"
import { sampleItemsLayer } from "../source/SampleItems.layer.ts"
import { EditValue, UndoRefused } from "@beep/table-schema/Edit"
import type { StoreWrite, UndoSent } from "./EditLog.fixture.ts"
import { quantityCell, visitOf, whole } from "./EditLog.fixture.ts"

const Row = S.Int.check(S.isBetween({ minimum: 0, maximum: 2 }))
const Step = S.Int.check(S.isBetween({ minimum: 0, maximum: 2 }))

// This visit's own steps: an edit of a row's quantity, some steps on from what it holds, or Ctrl+Z.
const OwnStep = S.TaggedUnion({
  Edit: { row: Row, by: Step },
  Undo: {}
})

// Any step: this visit's, someone else's save, or an edit met by someone else's save and settled with "Save mine".
const AnyStep = S.TaggedUnion({
  Edit: { row: Row, by: Step },
  Undo: {},
  Other: { row: Row, by: Step },
  Conflict: { row: Row, mine: Step, theirs: Step }
})

const integerOf = (value: EditValue): number => (EditValue.guards.Integer(value) ? value.value : Number.NaN)

// An undo wrote over nothing unseen: the row held the value its entry left, and every write to its row since the
// entry was sent is this visit's, or someone else's that a save of this visit was answered with, of the very value it
// typed.
const overNothingUnseen = (
  writes: ReadonlyArray<StoreWrite>,
  claimed: ReadonlyArray<StoreWrite>,
  sent: UndoSent
): boolean =>
  A.every(
    A.filter(
      writes,
      (write) =>
        write.row === sent.edit.row && write.revision > sent.entry.revision && write.revision <= sent.edit.revision
    ),
    (write) =>
      write.who === "Visit" ||
      A.some(
        claimed,
        (own) => own.row === write.row && own.revision === write.revision && own.quantity === write.quantity
      )
  )

layer(sampleItemsLayer)("the undo chain over the held items", (it) => {
  it.effect.prop(
    "with no other writer, undoing every edit restores every row exactly, and no undo is refused",
    [S.Array(OwnStep).check(S.isMaxLength(12))],
    Effect.fnUntraced(function* ([steps]) {
      const visit = yield* visitOf()
      const start = yield* visit.quantities()
      for (const step of steps) {
        if (step._tag === "Edit") {
          const row = visit.rows[step.row]!
          const now = yield* visit.quantityNow(row)
          yield* visit.edit(row, now + step.by)
        } else {
          const undone = yield* visit.undo()
          if (Result.isFailure(undone)) expect(undone.failure).toEqual(UndoRefused.cases.Nothing.make({}))
          else expect(SaveAnswer.guards.Saved(undone.success.answer)).toBe(true)
        }
      }
      for (let left = 0; left < 40; left++) {
        const undone = yield* visit.undo()
        if (Result.isFailure(undone)) {
          expect(undone.failure).toEqual(UndoRefused.cases.Nothing.make({}))
          break
        }
        expect(SaveAnswer.guards.Saved(undone.success.answer)).toBe(true)
      }
      const end = yield* visit.quantities()
      expect(end).toEqual(start)
    }),
    { arbitrary: { runs: 50 } }
  )

  it.effect.prop(
    "with other writers, no undo afterwards writes over a value the person has not seen",
    [S.Array(AnyStep).check(S.isMaxLength(14))],
    Effect.fnUntraced(function* ([steps]) {
      const visit = yield* visitOf()
      const undoAndCheck = Effect.fnUntraced(function* () {
        const undone = yield* visit.undo()
        if (Result.isSuccess(undone) && SaveAnswer.guards.Saved(undone.success.answer)) {
          const writes = yield* Ref.get(visit.writes)
          const claimed = yield* Ref.get(visit.claimed)
          expect(overNothingUnseen(writes, claimed, undone.success)).toBe(true)
          // The row held the value the entry left: the undo replaced what the person saw.
          const last = A.findLast(
            writes,
            (write) => write.row === undone.success.edit.row && write.revision === undone.success.edit.revision
          )
          expect(O.map(last, (write) => write.quantity)).toEqual(O.some(integerOf(undone.success.entry.after)))
        }
        return undone
      })
      for (const step of steps) {
        if (step._tag === "Undo") {
          yield* undoAndCheck()
          continue
        }
        const row = visit.rows[step.row]!
        const now = yield* visit.quantityNow(row)
        if (step._tag === "Edit") yield* visit.edit(row, now + step.by)
        if (step._tag === "Other") yield* visit.other(row, now + step.by)
        if (step._tag === "Conflict") yield* visit.conflict(row, now + 1 + step.mine, now + 1 + step.theirs)
      }
      for (let left = 0; left < 40; left++) {
        const undone = yield* undoAndCheck()
        if (Result.isFailure(undone) && UndoRefused.guards.Nothing(undone.failure)) break
      }
    }),
    { arbitrary: { runs: 60 } }
  )
})

layer(sampleItemsLayer)("one cell's editor over the held source", (it) => {
  it.effect.prop(
    "someone else's save between Opened and Confirmed ends in a conflict and never a write, unless they saved the value typed",
    [Row, Step, Step],
    Effect.fnUntraced(function* ([index, theirs, typed]) {
      const visit = yield* visitOf()
      const row = visit.rows[index]!
      const stored = yield* visit.storedOf(row)
      const item = O.getOrThrow(stored)
      const before = item.quantityOnHand
      const open = update(initial, quantityCell(row), visit.opened(item)).state
      yield* visit.other(row, before + theirs)
      const meddled = yield* SubscriptionRef.get(visit.store)
      const end = yield* visit.drive(row, open, [visit.confirmed(before + typed)])
      const after = yield* SubscriptionRef.get(visit.store)
      expect(after).toBe(meddled)
      if (typed === 0 || typed === theirs) {
        expect(end).toEqual(initial)
        return
      }
      expect(State.guards.Conflicted(end)).toBe(true)
      if (State.guards.Conflicted(end)) {
        expect([end.stored, end.revision]).toEqual([whole(before + theirs), item.revision + 1])
        expect([end.edit.after, end.edit.revision]).toEqual([whole(before + typed), item.revision])
      }
    }),
    { arbitrary: { runs: 60 } }
  )
})
