/**
 * How an import's history is told from the model's rows of its confirms: the rule both stores of `ImportResultStore`
 * follow, and what of it a screen is told. The one thing not to break: a take-back's walk writes its whole totals on
 * every confirm it reversed, so its numbers are read from one of those rows and never added up.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as Struct from "effect/Struct"

import { ImportEvent } from "@inventory/catalog-contract/Import/values/ImportEvent.value"
import { ConfirmId } from "@inventory/catalog-contract/values/ConfirmId.id"

import { finishedLate } from "./ImportBatches.rules.ts"
import { StoredEvent } from "./values/StoredEvent.value.ts"

/**
 * One confirm as a store reads it: what is stored of the confirm, and of the take-back that reversed it.
 *
 * @category models
 */
export type ConfirmRead = {
  readonly confirmed: StoredEvent.Confirmed
  /** The take-back as this confirm's own row holds it; none while the confirm is in force. */
  readonly takenBack: O.Option<StoredEvent.TakenBack>
}

/** The confirms in the order they were pressed. */
const byConfirm: Order.Order<ConfirmRead> = Order.mapInput(DateTime.Order, ({ confirmed }: ConfirmRead) => confirmed.at)

/**
 * The import's events in the order they happened: each confirm, and each take-back once, as the first confirm it
 * reversed holds it. Two confirms of one moment keep the order they are given in, so a store hands them over in the
 * order it recorded them.
 *
 * **Example** (Tell one take-back of two confirms once)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 * import { storedHistoryOf } from "@inventory/catalog-domain/Draft/StoredHistory.rules"
 * import { TakeBackCounts } from "@inventory/catalog-domain/Draft/values/ImportBatch.value"
 * import { StoredEvent } from "@inventory/catalog-domain/Draft/values/StoredEvent.value"
 *
 * const read = (confirm: string, minute: number) => ({
 *   confirmed: StoredEvent.cases.Confirmed.make({
 *     confirm, by: "Ana", at: DateTime.makeUnsafe(minute * 60_000), counts: O.none(), writtenAt: O.none()
 *   }),
 *   takenBack: O.some(StoredEvent.cases.TakenBack.make({
 *     takeBack: "back-1", confirm, by: "Ana", at: DateTime.makeUnsafe(600_000),
 *     counts: O.some(TakeBackCounts.make({ removed: 3, restored: 0, kept: 0 })), finishedAt: O.none()
 *   }))
 * })
 *
 * A.map(storedHistoryOf([read("second", 2), read("first", 1)]), ({ confirm }) => confirm)
 * // => ["first", "second", "first"]
 * ```
 *
 * @category getters
 */
export const storedHistoryOf = (reads: ReadonlyArray<ConfirmRead>): ReadonlyArray<StoredEvent> => {
  const ordered = A.sort(reads, byConfirm)
  const takeBacks = A.dedupeWith(
    A.getSomes(A.map(ordered, ({ takenBack }) => takenBack)),
    (one, other) => one.takeBack === other.takeBack
  )
  const events: ReadonlyArray<StoredEvent> = [...A.map(ordered, ({ confirmed }) => confirmed), ...takeBacks]
  return A.sort(
    events,
    Order.mapInput(DateTime.Order, (event: StoredEvent) => event.at)
  )
}

/** Whether what was pressed at `pressedAt` was stored late; not said where no line holds the time it was stored. */
const storedLate = (times: { readonly pressedAt: DateTime.Utc; readonly storedAt: O.Option<DateTime.Utc> }): boolean =>
  O.exists(times.storedAt, (at) => finishedLate({ pressedAt: times.pressedAt, at }))

/** One event as the screen reads it; none while its counts are not stored. */
const toldOf = StoredEvent.match({
  Confirmed: ({ confirm, by, at, counts, writtenAt }): O.Option<ImportEvent> =>
    O.map(counts, (counted) =>
      ImportEvent.cases.Confirmed.make(
        Struct.assign(counted, {
          batchId: ConfirmId.make(confirm),
          by,
          at,
          finishedLate: storedLate({ pressedAt: at, storedAt: writtenAt })
        })
      )
    ),
  TakenBack: ({ confirm, by, at, counts, finishedAt }): O.Option<ImportEvent> =>
    O.map(counts, (counted) =>
      ImportEvent.cases.TakenBack.make(
        Struct.assign(counted, {
          batchId: ConfirmId.make(confirm),
          by,
          at,
          finishedLate: storedLate({ pressedAt: at, storedAt: finishedAt })
        })
      )
    )
})

/**
 * The events of an import's history the person is told, each with its numbers and whether it finished late.
 *
 * **Details**
 *
 * An event whose counts are not stored yet is left out, so no screen reads a number nobody counted. It is told once
 * its items are written.
 *
 * **Example** (Leave out a confirm that is still being written)
 *
 * ```ts
 * import * as DateTime from "effect/DateTime"
 * import * as O from "effect/Option"
 * import { toldHistoryOf } from "@inventory/catalog-domain/Draft/StoredHistory.rules"
 * import { StoredEvent } from "@inventory/catalog-domain/Draft/values/StoredEvent.value"
 *
 * toldHistoryOf([StoredEvent.cases.Confirmed.make({
 *   confirm: "1f0c2f52-9c51-4c0e-8f0e-6f6f1a5f7a10", by: "Ana", at: DateTime.makeUnsafe(0),
 *   counts: O.none(), writtenAt: O.none()
 * })])
 * // => []
 * ```
 *
 * @category getters
 */
export const toldHistoryOf = (events: ReadonlyArray<StoredEvent>): ReadonlyArray<ImportEvent> =>
  A.getSomes(A.map(events, toldOf))

/**
 * Whether the import's last event is a take-back whose items are still being taken back.
 *
 * **Details**
 *
 * The take-back is stored at its press, and its counts once the model has recorded every item. Until then its confirms
 * read as in force, though the model holds none in force and refuses a second take-back, a reopening and a removal.
 *
 * @category predicates
 */
export const takeBackUnderWay = (events: ReadonlyArray<StoredEvent>): boolean =>
  O.exists(A.last(events), (event) => StoredEvent.guards.TakenBack(event) && O.isNone(event.counts))

/**
 * Whether the import has a confirm in force and none in force created or replaced an item.
 *
 * **Details**
 *
 * A confirm is in force until a take-back that came after it. One whose counts are not stored yet is still being
 * written, so nothing is said of what it did.
 *
 * @category predicates
 */
export const importedNothing = (events: ReadonlyArray<StoredEvent>): boolean => {
  const inForce = A.takeWhile(A.reverse(events), StoredEvent.guards.Confirmed)
  return (
    A.isReadonlyArrayNonEmpty(inForce)
    && A.every(inForce, ({ counts }) => O.exists(counts, ({ created, updated }) => created + updated === 0))
  )
}
