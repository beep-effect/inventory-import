/**
 * How an import's history is told from the model's rows of its confirms: the rule both stores of `ImportResultStore`
 * follow. The one thing not to break: a take-back's walk writes its whole totals on every confirm it reversed, so its
 * numbers are read from one of those rows and never added up.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as Order from "effect/Order"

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

/** The confirms in the order they were recorded, by id where two share a moment. */
const byConfirm: Order.Order<ConfirmRead> = Order.combine(
  Order.mapInput(DateTime.Order, ({ confirmed }: ConfirmRead) => confirmed.at),
  Order.mapInput(Order.String, ({ confirmed }: ConfirmRead) => confirmed.confirm)
)

/**
 * The import's events in the order they happened: each confirm, and each take-back once, as the first confirm it
 * reversed holds it.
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
