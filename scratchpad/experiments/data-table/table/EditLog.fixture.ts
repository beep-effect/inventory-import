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
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"
import * as SubscriptionRef from "effect/SubscriptionRef"

import type { StoredItem } from "@inventory/catalog-contract/Item/values/StoredItem.value"

import { itemsTable } from "../DataTable.data.tsx"
import { PropertyApiName } from "@beep/table-schema/Identifier"
import { update } from "@inventory/data-table/CellEdit.rules"
import { initial } from "@inventory/data-table/CellEdit.data"
import { Intent } from "@inventory/data-table/values/Intent.value"
import { Message } from "@inventory/data-table/values/Message.value"
import { State } from "@inventory/data-table/values/State.value"
import { SaveAnswer } from "@inventory/data-table/values/SaveAnswer.value"
import { DraftReading } from "@inventory/data-table/values/DraftReading.value"
import type { State as CellState } from "@inventory/data-table/values/State.value"
import { HeldItems } from "../source/HeldItems.service.ts"
import { heldItemsWrite } from "../source/HeldItems.write.ts"
import type { ItemRow } from "../source/ItemsSource.service.ts"
import { heldSamples } from "../source/LongSample.rules.ts"
import { SampleItems } from "../source/SampleItems.service.ts"
import type { CellEdit, LogNote, Revision } from "@beep/table-schema/Edit"
import { CellAt, EditLog, EditProblem, EditValue, RecordKey, SentEdit, UndoRefused } from "@beep/table-schema/Edit"
import { afterSent, forgetRow, sending, undoOf } from "@inventory/data-table/EditLog.rules"
import { SaveRefused } from "@inventory/data-table/values/SaveRefused.value"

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
const answerOf = (row: RecordKey, result: Result.Result<ItemRow, SaveRefused<ItemRow>>): SaveAnswer =>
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

/**
 * A fresh visit over the messy sample's first four rows.
 *
 * @category fixtures
 */
export const visitOf = Effect.fnUntraced(function* () {
  const samples = yield* SampleItems
  const store = yield* SubscriptionRef.make(heldSamples(samples, 1))
  const { write, meddle } = yield* heldItemsWrite(items).pipe(Effect.provideService(HeldItems, store))
  const log = yield* Ref.make(EditLog.make({}))
  const notes = yield* Ref.make<ReadonlyArray<LogNote>>([])
  const writes = yield* Ref.make<ReadonlyArray<StoreWrite>>([])
  const claimed = yield* Ref.make<ReadonlyArray<StoreWrite>>([])
  const rows = A.map(A.take(samples.Messy, 4), (item) => RecordKey.make(item.id))

  const storedOf = (row: RecordKey): Effect.Effect<O.Option<StoredItem>> =>
    SubscriptionRef.get(store).pipe(Effect.map((held) => A.findFirst(held.Messy, (item) => String(item.id) === row)))

  const quantityOf = (row: RecordKey) =>
    Effect.map(storedOf(row), O.map((item) => item.quantityOnHand))

  /** A row's quantity as stored now, -1 once it is gone. */
  const quantityNow = (row: RecordKey) => Effect.map(quantityOf(row), O.getOrElse(() => -1))

  /** Every row's quantity as stored now, in order. */
  const quantities = () => Effect.forEach(rows, quantityNow, { concurrency: 1 })

  // Runs a write to `row` and keeps who made it, when the store's revision of the row rose.
  const tracked = Effect.fnUntraced(function* <A, E>(
    row: RecordKey,
    who: StoreWrite["who"],
    effect: Effect.Effect<A, E>
  ) {
    const before = yield* storedOf(row)
    const result = yield* Effect.result(effect)
    const after = yield* storedOf(row)
    if (O.isSome(after) && O.exists(before, (item) => after.value.revision > item.revision))
      yield* Ref.update(
        writes,
        A.append({ row, revision: after.value.revision, who, quantity: after.value.quantityOnHand })
      )
    return result
  })

  const send = Effect.fnUntraced(function* (sent: SentEdit) {
    yield* Ref.update(log, sending(sent.edit.row))
    const result = yield* tracked(sent.edit.row, "Visit", write.save(sent.edit))
    const answer = answerOf(sent.edit.row, result)
    // Answered as stored with no write of this visit's: someone else had saved the very value, and the source cannot
    // say so; the log takes it as this visit's.
    const latest = yield* Ref.get(writes)
    if (
      SaveAnswer.guards.Saved(answer) &&
      !A.some(latest, (write) => write.row === sent.edit.row && write.revision === answer.saved && write.who === "Visit")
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

  /** Someone else saves a quantity, at the stored revision. */
  const other = (row: RecordKey, quantity: number) =>
    tracked(row, "Other", meddle.saveAsSomeoneElse(quantityCell(row), whole(quantity)))

  // Runs one cell's editor through `messages`, sending each save it asks for and answering it, and gives its end.
  const drive = Effect.fnUntraced(function* (row: RecordKey, from: CellState, messages: ReadonlyArray<Message>) {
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

  const opened = (item: StoredItem) =>
    Message.cases.Opened.make({
      before: whole(item.quantityOnHand),
      text: String(item.quantityOnHand),
      revision: item.revision
    })

  const confirmed = (quantity: number) =>
    Message.cases.Confirmed.make({ reading: DraftReading.cases.Read.make({ value: whole(quantity) }), leave: "Stay" })

  /** This visit edits a row's quantity: opened on the row as stored, typed, Enter. */
  const edit = Effect.fnUntraced(function* (row: RecordKey, quantity: number) {
    const item = yield* storedOf(row)
    if (O.isNone(item)) return initial
    return yield* drive(row, initial, [opened(item.value), confirmed(quantity)])
  })

  /**
   * This visit opens a row's quantity, someone else saves `theirs` before Enter, and the person types `mine`; met by
   * the conflict, the person chooses "Save mine".
   */
  const conflict = Effect.fnUntraced(function* (row: RecordKey, mine: number, theirs: number) {
    const item = yield* storedOf(row)
    if (O.isNone(item)) return initial
    const open = update(initial, quantityCell(row), opened(item.value)).state
    yield* other(row, theirs)
    const met = yield* drive(row, open, [confirmed(mine)])
    return State.guards.Conflicted(met) ? yield* drive(row, met, [Message.cases.KeptMine.make({})]) : met
  })

  /** Ctrl+Z: the next undo sent, or why none; a row changed since leaves the log. */
  const undo = Effect.fnUntraced(function* () {
    const held = yield* SubscriptionRef.get(store)
    const revisions = HashMap.fromIterable(A.map(held.Messy, (item) => [RecordKey.make(item.id), item.revision] as const))
    const current = yield* Ref.get(log)
    const next = undoOf(current, revisions)
    if (Result.isFailure(next)) {
      const refused = next.failure
      if (UndoRefused.guards.ChangedSince(refused)) yield* Ref.update(log, forgetRow(refused.row))
      return Result.fail(refused)
    }
    const entry = current.edits[0]!
    const answer = yield* send(SentEdit.cases.Undo.make({ edit: next.success }))
    return Result.succeed<UndoSent>({ entry, edit: next.success, answer })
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
    undo
  }
})
