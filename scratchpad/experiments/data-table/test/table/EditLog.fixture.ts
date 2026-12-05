/**
 * A visit as the log's tests run it: the held items in a store of their own with their one writer and the harness's
 * meddling, this visit's log, one cell's editor, and every write to the store with who made it, so a test can say
 * whose value an undo wrote over. `claimed` keeps each save the source answered as stored that this visit did not
 * write: someone else had saved the very value typed, which the answer cannot tell from this visit's own write. Every
 * edit is to Qty on hand.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as SubscriptionRef from "effect/SubscriptionRef"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { itemsTable } from "../../DataTable.data.tsx"
import { PropertyApiName } from "../../core/Identifier/Identifier.model.ts"
import type { State as CellState } from "../../primitives/CellEdit.state.ts"
import { DraftReading, Intent, Message, SaveAnswer, State, initial, update } from "../../primitives/CellEdit.state.ts"
import type { HeldSamples } from "../../source/HeldItems.service.ts"
import { HeldItems } from "../../source/HeldItems.service.ts"
import type { HeldMeddle } from "../../source/HeldItems.write.ts"
import { heldItemsWrite } from "../../source/HeldItems.write.ts"
import type { ItemRow } from "../../source/ItemsSource.service.ts"
import { heldSamples } from "../../source/LongSample.rules.ts"
import { SampleItems } from "../../source/SampleItems.service.ts"
import type { CellEdit, LogNote, Revision } from "../../table/Edit.ts"
import { CellAt, EditLog, EditProblem, EditValue, RecordKey, SentEdit, UndoRefused } from "../../table/Edit.ts"
import { afterSent, forgetRow, sending, undoOf } from "../../table/EditLog.rules.ts"
import type { TableWrite } from "../../table/TableWrite.ts"
import { SaveRefused } from "../../table/TableWrite.ts"

/**
 * One write to the store: the row, the revision it wrote, whose it was, and the quantity it left.
 *
 * @category fixtures
 */
export interface StoreWrite {
  readonly row: RecordKey
  readonly revision: Revision
  readonly who: "Visit" | "Other"
  readonly quantity: number
}

/**
 * An undo sent: the entry it undid, the edit sent, and the source's answer.
 *
 * @category fixtures
 */
export interface UndoSent {
  readonly entry: EditLog["edits"][number]
  readonly edit: CellEdit
  readonly answer: SaveAnswer
}

/**
 * A visit: the store, this visit's log and its notes, every write to the store, and the steps a test takes on it.
 *
 * @category fixtures
 */
export interface Visit {
  /** The messy sample's first four rows. */
  readonly rows: ReadonlyArray<RecordKey>
  readonly store: SubscriptionRef.SubscriptionRef<HeldSamples>
  readonly log: Ref.Ref<EditLog>
  readonly notes: Ref.Ref<ReadonlyArray<LogNote>>
  readonly writes: Ref.Ref<ReadonlyArray<StoreWrite>>
  readonly claimed: Ref.Ref<ReadonlyArray<StoreWrite>>
  readonly write: TableWrite<ItemRow>
  readonly meddle: HeldMeddle
  /** A row as stored now. */
  readonly storedOf: (row: RecordKey) => Effect.Effect<O.Option<StoredItem>>
  /** A row's quantity as stored now. */
  readonly quantityOf: (row: RecordKey) => Effect.Effect<O.Option<number>>
  /** A row's quantity as stored now: these tests remove no row, so a row gone ends the test. */
  readonly quantityNow: (row: RecordKey) => Effect.Effect<number>
  /** Every row's quantity as stored now, in order. */
  readonly quantities: Effect.Effect<ReadonlyArray<number>>
  /** Someone else saves a quantity, at the stored revision. */
  readonly other: {
    (quantity: number): (row: RecordKey) => Effect.Effect<Result.Result<ItemRow, SaveRefused<ItemRow>>>
    (row: RecordKey, quantity: number): Effect.Effect<Result.Result<ItemRow, SaveRefused<ItemRow>>>
  }
  /** Runs one cell's editor through `messages`, sending each save it asks for and answering it, and gives its end. */
  readonly drive: {
    (from: CellState, messages: ReadonlyArray<Message>): (row: RecordKey) => Effect.Effect<CellState>
    (row: RecordKey, from: CellState, messages: ReadonlyArray<Message>): Effect.Effect<CellState>
  }
  /** This visit edits a row's quantity: opened on the row as stored, typed, Enter. */
  readonly edit: {
    (quantity: number): (row: RecordKey) => Effect.Effect<CellState>
    (row: RecordKey, quantity: number): Effect.Effect<CellState>
  }
  /**
   * This visit opens a row's quantity, someone else saves `theirs` before Enter, and the person types `mine`; met by
   * the conflict, the person chooses "Save mine".
   */
  readonly conflict: {
    (mine: number, theirs: number): (row: RecordKey) => Effect.Effect<CellState>
    (row: RecordKey, mine: number, theirs: number): Effect.Effect<CellState>
  }
  /** The editor opened on a stored row. */
  readonly opened: (item: StoredItem) => Message
  /** Enter on a quantity typed. */
  readonly confirmed: (quantity: number) => Message
  /** Ctrl+Z: the next undo sent, or why none; a row changed since leaves the log. */
  readonly undo: Effect.Effect<Result.Result<UndoSent, UndoRefused>>
}

const items = Result.getOrThrow(itemsTable)
const quantityOnHand = PropertyApiName.make("quantityOnHand")

/**
 * A whole number as an edit's value.
 *
 * @category fixtures
 */
export const whole = (value: number) => EditValue.cases.Integer.make({ value })

/**
 * Qty on hand of a row, as a cell.
 *
 * @category fixtures
 */
export const quantityCell = (row: RecordKey) => CellAt.make({ row, property: quantityOnHand })

// The source's answer as one cell needs it.
const answerOf: {
  (result: Result.Result<ItemRow, SaveRefused<ItemRow>>): (row: RecordKey) => SaveAnswer
  (row: RecordKey, result: Result.Result<ItemRow, SaveRefused<ItemRow>>): SaveAnswer
} = dual(2, (row: RecordKey, result: Result.Result<ItemRow, SaveRefused<ItemRow>>): SaveAnswer =>
  Result.match(result, {
    onSuccess: (saved) => SaveAnswer.cases.Saved.make({ saved: saved.revision }),
    onFailure: SaveRefused.$match({
      Invalid: ({ problem }) => SaveAnswer.cases.Refused.make({ refusal: "Invalid", problem }),
      NotAllowed: ({ problem }) => SaveAnswer.cases.Refused.make({ refusal: "NotAllowed", problem }),
      Unavailable: ({ problem }) => SaveAnswer.cases.Refused.make({ refusal: "Unavailable", problem }),
      Gone: () =>
        SaveAnswer.cases.Refused.make({
          refusal: "Gone",
          problem: EditProblem.make({ property: quantityOnHand, words: `${row} is not there any more.` })
        }),
      ChangedMeanwhile: ({ stored, revision }) =>
        SaveAnswer.cases.ChangedMeanwhile.make({ stored: whole(stored.quantityOnHand), revision })
    })
  })
)

/**
 * A fresh visit over the messy sample's first four rows.
 *
 * @category fixtures
 */
export const visitOf = Effect.fnUntraced(function* (): Effect.fn.Return<Visit, never, SampleItems> {
  const samples = yield* SampleItems
  const store = yield* SubscriptionRef.make(heldSamples(samples, 1))
  const { write, meddle } = yield* heldItemsWrite(items).pipe(Effect.provideService(HeldItems, store))
  const log = yield* Ref.make(EditLog.make({}))
  const notes = yield* Ref.make<ReadonlyArray<LogNote>>([])
  const writes = yield* Ref.make<ReadonlyArray<StoreWrite>>([])
  const claimed = yield* Ref.make<ReadonlyArray<StoreWrite>>([])
  const rows = A.map(A.take(samples.Messy, 4), (item) => RecordKey.make(item.id))

  const storedOf = (row: RecordKey): Effect.Effect<O.Option<StoredItem>> =>
    store.pipe(
      SubscriptionRef.get,
      Effect.map((held) => A.findFirst(held.Messy, (item) => String(item.id) === row))
    )

  const quantityOf = (row: RecordKey) =>
    Effect.map(
      storedOf(row),
      O.map((item) => item.quantityOnHand)
    )

  const quantityNow = (row: RecordKey) => Effect.map(quantityOf(row), O.getOrThrow)

  const quantities = Effect.forEach(rows, quantityNow, { concurrency: 1 })

  // Runs a write to `row` and keeps who made it, when the store's revision of the row rose.
  const tracked: {
    (
      who: StoreWrite["who"],
      effect: Effect.Effect<ItemRow, SaveRefused<ItemRow>>
    ): (row: RecordKey) => Effect.Effect<Result.Result<ItemRow, SaveRefused<ItemRow>>>
    (
      row: RecordKey,
      who: StoreWrite["who"],
      effect: Effect.Effect<ItemRow, SaveRefused<ItemRow>>
    ): Effect.Effect<Result.Result<ItemRow, SaveRefused<ItemRow>>>
  } = dual(
    3,
    Effect.fnUntraced(function* (
      row: RecordKey,
      who: StoreWrite["who"],
      effect: Effect.Effect<ItemRow, SaveRefused<ItemRow>>
    ): Effect.fn.Return<Result.Result<ItemRow, SaveRefused<ItemRow>>> {
      const before = yield* storedOf(row)
      const result = yield* Effect.result(effect)
      const after = yield* storedOf(row)
      const rose = O.filter(after, (now) => O.exists(before, (item) => now.revision > item.revision))
      yield* O.match(rose, {
        onNone: () => Effect.void,
        onSome: (now) =>
          Ref.update(writes, A.append({ row, revision: now.revision, who, quantity: now.quantityOnHand }))
      })
      return result
    })
  )

  const send = Effect.fnUntraced(function* (sent: SentEdit): Effect.fn.Return<SaveAnswer> {
    yield* Ref.update(log, sending(sent.edit.row))
    const result = yield* tracked(sent.edit.row, "Visit", write.save(sent.edit))
    const answer = answerOf(sent.edit.row, result)
    // Answered as stored with no write of this visit's: someone else had saved the very value, and the source cannot
    // say so; the log takes it as this visit's.
    const latest = yield* Ref.get(writes)
    if (
      SaveAnswer.guards.Saved(answer) &&
      !A.some(
        latest,
        (write) => write.row === sent.edit.row && write.revision === answer.saved && write.who === "Visit"
      )
    )
      yield* Ref.update(
        claimed,
        A.append({
          row: sent.edit.row,
          revision: answer.saved,
          who: "Visit" as const,
          quantity: EditValue.guards.Integer(sent.edit.after) ? sent.edit.after.value : Number.NaN
        })
      )
    const current = yield* Ref.get(log)
    const next = afterSent(current, sent, answer)
    yield* Ref.set(log, next.log)
    yield* Ref.update(notes, A.appendAll(next.notes))
    return answer
  })

  const other: Visit["other"] = dual(2, (row: RecordKey, quantity: number) =>
    tracked(row, "Other", meddle.saveAsSomeoneElse(quantityCell(row), whole(quantity)))
  )

  const drive: Visit["drive"] = dual(
    3,
    Effect.fnUntraced(function* (
      row: RecordKey,
      from: CellState,
      messages: ReadonlyArray<Message>
    ): Effect.fn.Return<CellState> {
      let state = from
      for (const message of messages) {
        const step = update(state, quantityCell(row), message)
        state = step.state
        for (const intent of step.intents) {
          if (Intent.guards.Save(intent)) {
            const answer = yield* send(SentEdit.cases.Save.make({ edit: intent.edit }))
            state = update(state, quantityCell(row), Message.cases.Answered.make({ answer })).state
          }
        }
      }
      return state
    })
  )

  const opened = (item: StoredItem): Message =>
    Message.cases.Opened.make({
      before: whole(item.quantityOnHand),
      text: String(item.quantityOnHand),
      revision: item.revision
    })

  const confirmed = (quantity: number): Message =>
    Message.cases.Confirmed.make({ reading: DraftReading.cases.Read.make({ value: whole(quantity) }), leave: "Stay" })

  const edit: Visit["edit"] = dual(
    2,
    Effect.fnUntraced(function* (row: RecordKey, quantity: number): Effect.fn.Return<CellState> {
      const stored = yield* storedOf(row)
      return yield* O.match(stored, {
        onNone: () => Effect.succeed(initial),
        onSome: (item) => drive(row, initial, [opened(item), confirmed(quantity)])
      })
    })
  )

  const conflict: Visit["conflict"] = dual(
    3,
    Effect.fnUntraced(function* (row: RecordKey, mine: number, theirs: number): Effect.fn.Return<CellState> {
      const stored = yield* storedOf(row)
      return yield* O.match(stored, {
        onNone: () => Effect.succeed(initial),
        onSome: Effect.fnUntraced(function* (item): Effect.fn.Return<CellState> {
          const open = update(initial, quantityCell(row), opened(item)).state
          yield* other(row, theirs)
          const met = yield* drive(row, open, [confirmed(mine)])
          return State.guards.Conflicted(met) ? yield* drive(row, met, [Message.cases.KeptMine.make({})]) : met
        })
      })
    })
  )

  const undoNext = Effect.fnUntraced(function* (): Effect.fn.Return<Result.Result<UndoSent, UndoRefused>> {
    const held = yield* SubscriptionRef.get(store)
    const revisions = HashMap.fromIterable(
      A.map(held.Messy, (item) => [RecordKey.make(item.id), item.revision] as const)
    )
    const current = yield* Ref.get(log)
    return yield* Result.match(undoOf(current, revisions), {
      onFailure: (refused) =>
        Effect.as(
          UndoRefused.guards.ChangedSince(refused) ? Ref.update(log, forgetRow(refused.row)) : Effect.void,
          Result.fail(refused)
        ),
      onSuccess: Effect.fnUntraced(function* (sent): Effect.fn.Return<Result.Result<UndoSent, UndoRefused>> {
        // An undo is sent only for the log's first entry.
        const entry = O.getOrThrow(A.head(current.edits))
        const answer = yield* send(SentEdit.cases.Undo.make({ edit: sent }))
        return Result.succeed({ entry, edit: sent, answer })
      })
    })
  })

  return {
    rows,
    store,
    log,
    notes,
    writes,
    claimed,
    write,
    meddle,
    storedOf,
    quantityOf,
    quantityNow,
    quantities,
    other,
    edit,
    conflict,
    drive,
    opened,
    confirmed,
    undo: Effect.suspend(undoNext)
  }
})
