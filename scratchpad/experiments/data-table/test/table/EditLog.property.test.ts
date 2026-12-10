/**
 * The undo chain over any sequence, on the held items: with no other writer, undoing every edit restores every row
 * exactly; with other people's writes and conflicts settled by "Save mine" among them, no undo writes over a value the
 * person has not seen. And one cell's editor over the held source: someone else's save between Opened and Confirmed
 * always ends in a conflict and never in a write, unless they saved the very value typed.
 */
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SubscriptionRef from "effect/SubscriptionRef"

import { EditValue, UndoRefused } from "@beep/table-schema/Edit"

import { initial } from "@inventory/data-table/CellEdit.data"
import { update } from "@inventory/data-table/CellEdit.rules"
import { SaveAnswer } from "@inventory/data-table/values/SaveAnswer.value"
import { State } from "@inventory/data-table/values/State.value"

import { sampleItemsLayer } from "../../source/SampleItems.layer.ts"
import type { SampleItems } from "../../source/SampleItems.service.ts"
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
const overNothingUnseen: {
  (claimed: ReadonlyArray<StoreWrite>, sent: UndoSent): (writes: ReadonlyArray<StoreWrite>) => boolean
  (writes: ReadonlyArray<StoreWrite>, claimed: ReadonlyArray<StoreWrite>, sent: UndoSent): boolean
} = dual(3, (writes: ReadonlyArray<StoreWrite>, claimed: ReadonlyArray<StoreWrite>, sent: UndoSent): boolean =>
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
)

layer(sampleItemsLayer)("the undo chain over the held items", (it) => {
  it.effect.prop(
    "with no other writer, undoing every edit restores every row exactly, and no undo is refused",
    [S.Array(OwnStep).check(S.isMaxLength(12))],
    Effect.fnUntraced(function* ([steps]): Effect.fn.Return<void, never, SampleItems> {
      const visit = yield* visitOf()
      const start = yield* visit.quantities
      // An undo is refused only when there is nothing left to undo; says whether it was.
      const refusedAsNothing = (undone: Result.Result<UndoSent, UndoRefused>): boolean =>
        Result.match(undone, {
          onFailure: (refused) => {
            expect(refused).toEqual(UndoRefused.cases.Nothing.make({}))
            return true
          },
          onSuccess: (sent) => {
            expect(SaveAnswer.guards.Saved(sent.answer)).toBe(true)
            return false
          }
        })
      for (const step of steps) {
        yield* OwnStep.match(step, {
          Edit: Effect.fnUntraced(function* ({ row, by }): Effect.fn.Return<void> {
            const key = O.getOrThrow(A.get(visit.rows, row))
            const now = yield* visit.quantityNow(key)
            yield* visit.edit(key, now + by)
          }),
          Undo: () => Effect.map(visit.undo, refusedAsNothing)
        })
      }
      let done = false
      for (let left = 0; left < 40 && !done; left++) {
        const undone = yield* visit.undo
        done = refusedAsNothing(undone)
      }
      const end = yield* visit.quantities
      expect(end).toEqual(start)
    }),
    { arbitrary: { runs: 50 } }
  )

  it.effect.prop(
    "with other writers, no undo afterwards writes over a value the person has not seen",
    [S.Array(AnyStep).check(S.isMaxLength(14))],
    Effect.fnUntraced(function* ([steps]): Effect.fn.Return<void, never, SampleItems> {
      const visit = yield* visitOf()
      const checkSaved = Effect.fnUntraced(function* (sent: UndoSent): Effect.fn.Return<void> {
        const writes = yield* Ref.get(visit.writes)
        const claimed = yield* Ref.get(visit.claimed)
        expect(overNothingUnseen(writes, claimed, sent)).toBe(true)
        // The row held the value the entry left: the undo replaced what the person saw.
        const last = A.findLast(writes, (write) => write.row === sent.edit.row && write.revision === sent.edit.revision)
        expect(O.map(last, (write) => write.quantity)).toEqual(O.some(integerOf(sent.entry.after)))
      })
      const undoAndCheck = Effect.fnUntraced(function* (): Effect.fn.Return<Result.Result<UndoSent, UndoRefused>> {
        const undone = yield* visit.undo
        yield* Result.match(undone, {
          onFailure: () => Effect.void,
          onSuccess: (sent) => (SaveAnswer.guards.Saved(sent.answer) ? checkSaved(sent) : Effect.void)
        })
        return undone
      })
      const rowAt = (index: number) => O.getOrThrow(A.get(visit.rows, index))
      for (const step of steps) {
        yield* AnyStep.match(step, {
          Undo: () => Effect.asVoid(undoAndCheck()),
          Edit: Effect.fnUntraced(function* ({ row, by }): Effect.fn.Return<void> {
            const now = yield* visit.quantityNow(rowAt(row))
            yield* visit.edit(rowAt(row), now + by)
          }),
          Other: Effect.fnUntraced(function* ({ row, by }): Effect.fn.Return<void> {
            const now = yield* visit.quantityNow(rowAt(row))
            yield* visit.other(rowAt(row), now + by)
          }),
          Conflict: Effect.fnUntraced(function* ({ row, mine, theirs }): Effect.fn.Return<void> {
            const now = yield* visit.quantityNow(rowAt(row))
            yield* visit.conflict(rowAt(row), now + 1 + mine, now + 1 + theirs)
          })
        })
      }
      let done = false
      for (let left = 0; left < 40 && !done; left++) {
        const undone = yield* undoAndCheck()
        done = Result.match(undone, { onFailure: UndoRefused.guards.Nothing, onSuccess: () => false })
      }
    }),
    { arbitrary: { runs: 60 } }
  )
})

layer(sampleItemsLayer)("one cell's editor over the held source", (it) => {
  it.effect.prop(
    "someone else's save between Opened and Confirmed ends in a conflict and never a write, unless they saved the value typed",
    [Row, Step, Step],
    Effect.fnUntraced(function* ([index, theirs, typed]): Effect.fn.Return<void, never, SampleItems> {
      const visit = yield* visitOf()
      const row = O.getOrThrow(A.get(visit.rows, index))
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
